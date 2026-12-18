import { base64ToFloat32, floatToInt16, int16ToBase64 } from './audio';
import { CallRecorder } from './recorder';
import type { RecordingResult } from './types';

// Browser audio for a live call, independent of the voice provider: microphone capture in an
// AudioWorklet, gapless playback of the examiner's chunks, and the call recording. Runs in the
// browser only.

const WORKLET_NAME = 'mocktalk-mic-capture';
const WORKLET_CODE = `
class MicCapture extends AudioWorkletProcessor {
  process(inputs) {
    const channel = inputs[0] && inputs[0][0];
    if (channel) this.port.postMessage(channel.slice(0));
    return true;
  }
}
registerProcessor("${WORKLET_NAME}", MicCapture);
`;

type Playback = { startTime: number; receivedMs: number };

export class CallAudio {
   private stream?: MediaStream;
   private inputCtx?: AudioContext;
   private outputCtx?: AudioContext;
   private micNode?: AudioWorkletNode;
   private examinerTap?: MediaStreamAudioDestinationNode;
   private recorder: CallRecorder | null = null;
   private nextPlayTime = 0;
   private playing = new Set<AudioBufferSourceNode>();
   private items = new Map<string, Playback>();
   // Items whose audio was cut off by the student: late chunks of them are dropped, not played.
   private silenced = new Set<string>();
   private muted = false;
   private closed = false;

   constructor(private sampleRate: number) {}

   // Asks for the microphone and prepares audio. Call it from a click, so the browser allows sound.
   async prepare() {
      this.stream = await navigator.mediaDevices.getUserMedia({
         audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
            channelCount: 1,
         },
      });
      this.inputCtx = new AudioContext({ sampleRate: this.sampleRate });
      this.outputCtx = new AudioContext({ sampleRate: this.sampleRate });
      this.examinerTap = this.outputCtx.createMediaStreamDestination();
      await Promise.all([this.inputCtx.resume(), this.outputCtx.resume()]);
   }

   // Calls `onChunk` with base64 16-bit PCM for every piece of microphone audio.
   async startMicrophone(onChunk: (base64Pcm: string) => void) {
      if (!this.stream || !this.inputCtx)
         throw new Error('Call prepare() before connecting');
      const url = URL.createObjectURL(
         new Blob([WORKLET_CODE], { type: 'application/javascript' }),
      );
      await this.inputCtx.audioWorklet.addModule(url);
      URL.revokeObjectURL(url);

      this.micNode = new AudioWorkletNode(this.inputCtx, WORKLET_NAME);
      this.micNode.port.onmessage = (event: MessageEvent<Float32Array>) => {
         if (this.muted || this.closed) return;
         onChunk(int16ToBase64(floatToInt16(event.data)));
      };
      this.inputCtx.createMediaStreamSource(this.stream).connect(this.micNode);
   }

   playChunk(itemId: string, base64Pcm: string) {
      const ctx = this.outputCtx;

      if (!ctx || this.silenced.has(itemId)) return;

      const samples = base64ToFloat32(base64Pcm);
      const buffer = ctx.createBuffer(1, samples.length, this.sampleRate);
      buffer.copyToChannel(new Float32Array(samples), 0);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      // A second copy of the examiner's voice for the recording (the speakers are unchanged).
      if (this.examinerTap) source.connect(this.examinerTap);

      // Chunks are queued back to back so the speech is continuous.
      this.nextPlayTime = Math.max(this.nextPlayTime, ctx.currentTime);
      const item = this.items.get(itemId) ?? {
         startTime: this.nextPlayTime,
         receivedMs: 0,
      };
      item.receivedMs += buffer.duration * 1000;
      this.items.set(itemId, item);

      source.start(this.nextPlayTime);
      this.nextPlayTime += buffer.duration;
      this.playing.add(source);
      source.onended = () => this.playing.delete(source);
   }

   // How much of an item's audio has really been heard: never more than has arrived.
   playedMs(itemId: string): number {
      const item = this.items.get(itemId);

      if (!item || !this.outputCtx) return 0;
      const elapsed = (this.outputCtx.currentTime - item.startTime) * 1000;

      return Math.max(0, Math.min(elapsed, item.receivedMs));
   }

   // The student interrupted: stop speaking at once instead of finishing the queued audio.
   stopPlayback() {
      for (const id of this.items.keys()) this.silenced.add(id);
      for (const source of this.playing) {
         try {
            source.stop();
         } catch {
            // already finished
         }
      }
      this.playing.clear();
      this.nextPlayTime = 0;
   }

   setMuted(value: boolean) {
      this.muted = value;
   }

   startRecording() {
      if (!this.stream || !this.examinerTap) return;
      // The microphone and the examiner's voice go to the recorder only; the microphone is never played back.
      this.recorder = CallRecorder.start([
         this.stream,
         this.examinerTap.stream,
      ]);
   }

   async stopRecording(): Promise<RecordingResult | null> {
      const result = (await this.recorder?.stop()) ?? null;
      this.recorder = null;

      return result;
   }

   async close() {
      if (this.closed) return;
      this.closed = true;
      void this.recorder?.stop(); // only matters if stopRecording() was not called first
      this.stopPlayback();
      this.micNode?.disconnect();
      this.stream?.getTracks().forEach((track) => track.stop());
      await Promise.allSettled([
         this.inputCtx?.close(),
         this.outputCtx?.close(),
      ]);
   }
}
