import { START_NUDGE } from '../messages';
import type { TranscriptTurn } from '../types';

type Speaker = TranscriptTurn['speaker'];
type FinishedTurn = TranscriptTurn & { seq: number };

// What the protocol needs from the browser. Everything here is faked in the tests, so the logic runs
// without a WebSocket or audio hardware.
export interface ProtocolDeps {
   send(event: Record<string, unknown>): void;
   playAudio(itemId: string, base64Pcm: string): void;
   stopPlayback(): void;
   // Milliseconds of this item's audio that the student has actually heard so far.
   playedMs(itemId: string): number;
   now(): number; // ms since the call started
   onTurn(turn: FinishedTurn): void;
   onPartial(speaker: Speaker, text: string): void;
   onProviderError(message: string): void;
}

type Item = {
   id: string;
   speaker: Speaker;
   text: string;
   done: boolean;
   startedAtMs: number;
   endedAtMs: number;
};

// Speaks the OpenAI Realtime protocol (checked against the docs on 2026-11-08).
//
// The student's words are transcribed after the fact and can arrive after the examiner has already
// started answering, so the pieces are kept per conversation item and the finished turns are handed
// out in conversation order, not arrival order.
export class OpenAiRealtimeProtocol {
   private items = new Map<string, Item>();
   private order: string[] = [];
   private seq = 0;
   private speechStartedAt: number | null = null;
   private speechStoppedAt: number | null = null;
   private lastAudioItem: string | null = null;
   private truncated = new Set<string>();

   constructor(private deps: ProtocolDeps) {}

   // Makes the examiner greet first: like the other provider, it otherwise waits for the student.
   start() {
      this.sendText(START_NUDGE);
   }

   sendText(text: string) {
      this.deps.send({
         type: 'conversation.item.create',
         item: {
            type: 'message',
            role: 'user',
            content: [{ type: 'input_text', text }],
         },
      });
      this.deps.send({ type: 'response.create' });
   }

   sendAudio(base64Pcm: string) {
      this.deps.send({ type: 'input_audio_buffer.append', audio: base64Pcm });
   }

   // Closes what is still open, for example when the call ends mid-sentence.
   flush() {
      this.drain(true);
   }

   handle(raw: string) {
      let event: Record<string, unknown>;
      try {
         event = JSON.parse(raw);
      } catch {
         return; // not for us
      }
      const now = this.deps.now();
      const itemId = typeof event.item_id === 'string' ? event.item_id : '';

      switch (event.type) {
         case 'input_audio_buffer.speech_started':
            this.speechStartedAt = now;
            this.speechStoppedAt = null;
            this.interrupt();
            break;

         case 'input_audio_buffer.speech_stopped':
            this.speechStoppedAt = now;
            break;

         case 'input_audio_buffer.committed':
            // The turn's place in the conversation is fixed here, before its transcript exists.
            this.register(
               itemId,
               'student',
               this.speechStartedAt ?? now,
            ).endedAtMs = this.speechStoppedAt ?? now;
            this.speechStartedAt = this.speechStoppedAt = null;
            break;

         case 'conversation.item.input_audio_transcription.delta':
            this.addText(itemId, 'student', String(event.delta ?? ''), now);
            break;

         case 'conversation.item.input_audio_transcription.completed': {
            // The final text replaces the pieces, because it is the more accurate one.
            const item = this.register(itemId, 'student', now);
            item.text = String(event.transcript ?? '');
            item.done = true;
            this.drain();
            break;
         }

         case 'conversation.item.input_audio_transcription.failed': {
            this.register(itemId, 'student', now).done = true;
            this.drain();
            break;
         }

         case 'response.output_item.added': {
            const item = event.item as
               { id?: string; role?: string } | undefined;

            if (item?.id && item.role === 'assistant')
               this.register(item.id, 'examiner', now);
            break;
         }

         case 'response.output_audio.delta':
            if (itemId && typeof event.delta === 'string') {
               this.lastAudioItem = itemId;
               this.deps.playAudio(itemId, event.delta);
            }
            break;

         case 'response.output_audio_transcript.delta':
            this.addText(itemId, 'examiner', String(event.delta ?? ''), now);
            break;

         case 'response.output_audio_transcript.done': {
            // Also sent when the examiner was interrupted, so a cut-off turn still completes.
            const item = this.register(itemId, 'examiner', now);

            if (typeof event.transcript === 'string')
               item.text = event.transcript;
            item.endedAtMs = Math.max(item.startedAtMs, now);
            item.done = true;
            this.drain();
            break;
         }

         case 'response.done': {
            // Safety net: an answer that was cancelled before it had any speech still has to close.
            const output = (event.response as { output?: { id?: string }[] })
               ?.output;
            for (const { id } of output ?? []) {
               const item = id ? this.items.get(id) : undefined;

               if (item?.speaker === 'examiner') item.done = true;
            }
            this.drain();
            break;
         }

         case 'error': {
            const error = event.error as { message?: string } | undefined;
            this.deps.onProviderError(error?.message ?? 'unknown error');
            break;
         }
      }
   }

   // The student started talking: stop the examiner at once, and tell the server how much of its last
   // answer was really heard, so the conversation does not contain words that were never played.
   private interrupt() {
      this.deps.stopPlayback();
      const id = this.lastAudioItem;

      if (!id || this.truncated.has(id)) return;
      this.truncated.add(id);
      this.deps.send({
         type: 'conversation.item.truncate',
         item_id: id,
         content_index: 0,
         audio_end_ms: Math.max(0, Math.floor(this.deps.playedMs(id))),
      });
   }

   private register(id: string, speaker: Speaker, startedAtMs: number): Item {
      let item = this.items.get(id);

      if (!item) {
         item = {
            id,
            speaker,
            text: '',
            done: false,
            startedAtMs,
            endedAtMs: startedAtMs,
         };
         this.items.set(id, item);
         this.order.push(id);
      }

      return item;
   }

   private addText(id: string, speaker: Speaker, text: string, now: number) {
      if (!id || !text) return;
      const item = this.register(id, speaker, now);
      item.text += text;
      if (speaker === 'examiner') item.endedAtMs = now;
      this.deps.onPartial(speaker, item.text.trim());
   }

   // Hands out finished turns from the front of the conversation. A turn that is not finished yet
   // holds back the ones after it, which keeps the order right.
   private drain(force = false) {
      while (this.order.length > 0) {
         const item = this.items.get(this.order[0])!;

         if (!item.done && !force) return;
         this.order.shift();
         this.items.delete(item.id);

         const text = item.text.trim();

         if (!text) continue;
         this.deps.onTurn({
            seq: this.seq++,
            speaker: item.speaker,
            // The server limits a turn to 4,000 characters; a longer one is cut rather than rejected.
            text: text.slice(0, 4000),
            startedAtMs: item.startedAtMs,
            endedAtMs: Math.max(item.startedAtMs, item.endedAtMs),
         });
      }
   }
}
