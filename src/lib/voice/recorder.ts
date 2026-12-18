import type { RecordingResult } from './types';

type Choice = { recorderType: string; uploadType: RecordingResult['mimeType'] };

// Chrome and Firefox record webm/opus; Safari records mp4. The server only accepts the two base types.
export function pickRecordingType(
   isSupported: (type: string) => boolean,
): Choice | null {
   if (isSupported('audio/webm;codecs=opus'))
      return {
         recorderType: 'audio/webm;codecs=opus',
         uploadType: 'audio/webm',
      };
   if (isSupported('audio/mp4'))
      return { recorderType: 'audio/mp4', uploadType: 'audio/mp4' };
   if (isSupported('audio/webm'))
      return { recorderType: 'audio/webm', uploadType: 'audio/webm' };

   return null;
}

const CHUNK_MS = 5000;
const BITS_PER_SECOND = 32_000; // speech sounds fine at this rate and it is about 1.2 MB per 5 minutes

// Records several audio streams mixed into one file. Runs in the browser only.
export class CallRecorder {
   private chunks: Blob[] = [];
   private startedAt = Date.now();

   private constructor(
      private ctx: AudioContext,
      private recorder: MediaRecorder,
      private choice: Choice,
   ) {
      recorder.ondataavailable = (event) => {
         if (event.data.size > 0) this.chunks.push(event.data);
      };
   }

   // Returns null when this browser cannot record audio: the call itself is not affected.
   static start(streams: MediaStream[]): CallRecorder | null {
      if (typeof MediaRecorder === 'undefined') return null;
      const choice = pickRecordingType((type) =>
         MediaRecorder.isTypeSupported(type),
      );

      if (!choice) return null;

      const ctx = new AudioContext();
      const mix = ctx.createMediaStreamDestination();
      for (const stream of streams)
         ctx.createMediaStreamSource(stream).connect(mix);

      const recorder = new MediaRecorder(mix.stream, {
         mimeType: choice.recorderType,
         audioBitsPerSecond: BITS_PER_SECOND,
      });
      const instance = new CallRecorder(ctx, recorder, choice);
      recorder.start(CHUNK_MS);

      return instance;
   }

   stop(): Promise<RecordingResult | null> {
      return new Promise((resolve) => {
         const finish = () => {
            void this.ctx.close().catch(() => {});
            const blob = new Blob(this.chunks, {
               type: this.choice.recorderType,
            });
            resolve(
               blob.size > 0
                  ? {
                       blob,
                       mimeType: this.choice.uploadType,
                       durationSec: (Date.now() - this.startedAt) / 1000,
                    }
                  : null,
            );
         };

         if (this.recorder.state === 'inactive') return finish();
         this.recorder.onstop = finish;
         this.recorder.stop();
      });
   }
}
