import { ONE_MINUTE_MESSAGE } from '@/lib/voice/messages';
import type {
   RecordingResult,
   TranscriptTurn,
   VoiceProviderClient,
   VoiceStatus,
} from '@/lib/voice/types';

export type EndReason = 'student_ended' | 'time_up' | 'disconnected';
export type CallPhase =
   'idle' | 'starting' | 'live' | 'ending' | 'ended' | 'error';
type Turn = TranscriptTurn & { seq: number };

export type CallState = {
   phase: CallPhase;
   connection: VoiceStatus | null;
   remainingSec: number | null; // display only: the server enforces the real limit
   muted: boolean;
   caption: { speaker: TranscriptTurn['speaker']; text: string } | null;
   message: string | null; // an error or notice for the student
   unsavedTurns: number;
   endReason: EndReason | null;
   // off: the student did not agree; on: recording; saving: uploading after the call; saved / failed
   recording: 'off' | 'on' | 'saving' | 'saved' | 'failed';
};

export type StartResult = {
   provider: string;
   token: string;
   connectOptions: Record<string, unknown>;
   startedAt: string;
   expiresAt: string;
};

export type CallApi = {
   start(sessionId: string): Promise<StartResult>;
   // "rejected" means the server will never accept this batch (for example the window has closed).
   // Transient problems (network, 5xx) must throw instead, so the batch is kept and retried.
   saveTurns(sessionId: string, turns: Turn[]): Promise<'ok' | 'rejected'>;
   end(sessionId: string, reason: EndReason): Promise<void>;
   // Upload link, upload, confirm. Throws on any problem so the controller can retry.
   uploadRecording(
      sessionId: string,
      recording: RecordingResult,
   ): Promise<void>;
};

export type CallDeps = {
   sessionId: string;
   api: CallApi;
   requestMic: () => Promise<void>;
   createVoice: (provider: string) => Promise<VoiceProviderClient>;
   // True only if the student ticked "Record and save the conversation" for this session.
   recordingConsent?: boolean;
   now?: () => number;
};

const TICK_MS = 250;
const FLUSH_MS = 10_000;
const BATCH_SIZE = 50;
const ONE_MINUTE_SEC = 60;
const FINAL_ATTEMPTS = 3;

// Runs one call from the start request to the end request. No React in here, so the whole flow can
// be tested with fakes. The countdown is display only; the server decides the real times.
export class CallController {
   private state: CallState = {
      phase: 'idle',
      connection: null,
      remainingSec: null,
      muted: false,
      caption: null,
      message: null,
      unsavedTurns: 0,
      endReason: null,
      recording: 'off',
   };
   private listeners = new Set<() => void>();
   private voice?: VoiceProviderClient;
   private queue: Turn[] = [];
   private tickTimer?: ReturnType<typeof setInterval>;
   private flushTimer?: ReturnType<typeof setInterval>;
   private flushing: Promise<void> = Promise.resolve();
   private expiresAtLocalMs = 0;
   private oneMinuteSent = false;
   private readonly now: () => number;

   constructor(private deps: CallDeps) {
      this.now = deps.now ?? Date.now;
   }

   getState = () => this.state;

   subscribe = (listener: () => void) => {
      this.listeners.add(listener);

      return () => this.listeners.delete(listener);
   };

   async start(): Promise<void> {
      if (this.state.phase !== 'idle') return;
      this.set({ phase: 'starting', message: null });

      try {
         // Ask for the microphone first, so a refusal does not use up the session.
         await this.deps.requestMic();
      } catch {
         return this.set({
            phase: 'idle',
            message:
               'The microphone is blocked. Allow microphone access in your browser, then try again.',
         });
      }

      let started: StartResult;
      try {
         started = await this.deps.api.start(this.deps.sessionId);
      } catch (err) {
         return this.set({
            phase: 'idle',
            message: errorMessage(err, 'Could not start the call. Try again.'),
         });
      }

      // Compare server times with the local clock once, so the countdown follows the server.
      const clockOffset = Date.parse(started.startedAt) - this.now();
      this.expiresAtLocalMs = Date.parse(started.expiresAt) - clockOffset;
      this.startTimers();
      this.set({ phase: 'starting', remainingSec: this.remaining() });

      try {
         const voice = await this.deps.createVoice(started.provider);
         this.voice = voice;
         voice.onTurn((turn) => {
            this.queue.push(turn);
            this.set({ unsavedTurns: this.queue.length });
         });
         voice.onPartialCaption((speaker, text) =>
            this.set({ caption: { speaker, text } }),
         );
         voice.onStatus((status) => this.onConnection(status));
         await voice.prepare();
         await voice.connect(started.token, started.connectOptions);
         if (this.deps.recordingConsent) {
            voice.startRecording();
            this.set({ recording: 'on' });
         }
      } catch {
         // The session already started on the server, so close it instead of leaving it running.
         await this.end(
            'disconnected',
            'Could not connect to the examiner. The session was closed.',
         );
      }
   }

   setMuted(muted: boolean) {
      this.voice?.setMuted(muted);
      this.set({ muted });
   }

   async end(reason: EndReason, message: string | null = null): Promise<void> {
      if (this.state.phase === 'ending' || this.state.phase === 'ended') return;
      this.stopTimers();
      this.set({ phase: 'ending', endReason: reason, message });

      // The recorder stops first: disconnecting closes the audio it is reading.
      const recording =
         this.state.recording === 'on'
            ? await this.voice?.stopRecording().catch(() => null)
            : null;
      await this.voice?.disconnect().catch(() => {}); // also closes the turn being spoken
      await this.flush(FINAL_ATTEMPTS);

      for (let attempt = 1; attempt <= FINAL_ATTEMPTS; attempt++) {
         try {
            await this.deps.api.end(this.deps.sessionId, reason);
            // The server only takes the recording once the call has ended, so it goes up now. The screen
            // waits for it, because leaving the page would cancel the upload.
            await this.saveRecording(recording ?? null);

            return this.set({ phase: 'ended' });
         } catch {
            if (attempt < FINAL_ATTEMPTS) await sleep(500 * attempt);
         }
      }
      this.set({
         phase: 'error',
         message:
            'The call could not be closed properly. It will finish by itself; open the session to check.',
      });
   }

   // Stops everything without telling the server (for example when the page is closed).
   dispose() {
      this.stopTimers();
      void this.voice?.disconnect().catch(() => {});
   }

   private async saveRecording(recording: RecordingResult | null) {
      if (this.state.recording !== 'on') return;
      if (!recording) return this.set({ recording: 'failed' });

      this.set({ recording: 'saving' });
      for (let attempt = 1; attempt <= FINAL_ATTEMPTS; attempt++) {
         try {
            await this.deps.api.uploadRecording(this.deps.sessionId, recording);

            return this.set({ recording: 'saved' });
         } catch {
            if (attempt < FINAL_ATTEMPTS) await sleep(1000 * attempt);
         }
      }
      // The report does not depend on the audio, so this is a notice, not a failure of the call.
      this.set({ recording: 'failed' });
   }

   private onConnection(status: VoiceStatus) {
      this.set({ connection: status });
      const active =
         this.state.phase === 'starting' || this.state.phase === 'live';

      if (status === 'live' && this.state.phase === 'starting')
         this.set({ phase: 'live' });
      if ((status === 'closed' || status === 'error') && active) {
         void this.end(
            'disconnected',
            'The connection to the examiner was lost. Your answers so far are saved.',
         );
      }
   }

   private startTimers() {
      this.tickTimer = setInterval(() => this.tick(), TICK_MS);
      this.flushTimer = setInterval(() => void this.flush(1), FLUSH_MS);
   }

   private stopTimers() {
      clearInterval(this.tickTimer);
      clearInterval(this.flushTimer);
   }

   private remaining() {
      return Math.max(
         0,
         Math.ceil((this.expiresAtLocalMs - this.now()) / 1000),
      );
   }

   private tick() {
      const remainingSec = this.remaining();

      if (remainingSec !== this.state.remainingSec) this.set({ remainingSec });

      if (
         remainingSec <= ONE_MINUTE_SEC &&
         !this.oneMinuteSent &&
         this.state.phase === 'live'
      ) {
         this.oneMinuteSent = true;
         this.voice?.sendText(ONE_MINUTE_MESSAGE);
      }
      if (remainingSec <= 0) void this.end('time_up');
   }

   // Sends queued turns in batches. A failed batch stays in the queue for the next try.
   private flush(attempts: number): Promise<void> {
      this.flushing = this.flushing.then(() => this.flushNow(attempts));

      return this.flushing;
   }

   private async flushNow(attempts: number) {
      for (
         let attempt = 1;
         attempt <= attempts && this.queue.length > 0;
         attempt++
      ) {
         while (this.queue.length > 0) {
            const batch = this.queue.slice(0, BATCH_SIZE);
            try {
               await this.deps.api.saveTurns(this.deps.sessionId, batch); // "rejected" is dropped too
               this.queue.splice(0, batch.length);
               this.set({ unsavedTurns: this.queue.length });
            } catch {
               break; // keep it and try again
            }
         }
         if (this.queue.length > 0 && attempt < attempts)
            await sleep(500 * attempt);
      }
   }

   private set(patch: Partial<CallState>) {
      this.state = { ...this.state, ...patch };
      for (const listener of this.listeners) listener();
   }
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function errorMessage(err: unknown, fallback: string) {
   return err instanceof Error && err.message ? err.message : fallback;
}
