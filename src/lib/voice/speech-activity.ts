// Works out when the student really spoke, from the loudness of the microphone, because the voice
// provider only tells us when the transcript of an answer ARRIVED (after the student stopped talking).
// A real call on 2026-11-08 had every student turn stamped at its arrival: 16 seconds after the
// question ended, with no duration, so pace and pauses came out wrong.

export type SpeechWindow = {
   startMs: number; // first moment of speech since the last window
   endMs: number; // last moment of speech
   speechMs: number; // total time actually spoken, without the silences between phrases
};

export type SpeechActivityOptions = {
   // Loudness (RMS of samples between -1 and 1) above which the student counts as speaking. Speech with
   // echo cancellation is typically well above this; room noise well below.
   threshold?: number;
   // Silence this long ends a phrase. Short gaps between words stay inside one phrase.
   hangoverMs?: number;
   // A sound shorter than this (a click, a cough) is not speech.
   minSegmentMs?: number;
};

export class SpeechActivityTracker {
   private threshold: number;
   private hangoverMs: number;
   private minSegmentMs: number;
   private segments: { start: number; end: number }[] = [];
   private segmentStart: number | null = null;
   private lastLoud = 0;

   constructor(options: SpeechActivityOptions = {}) {
      this.threshold = options.threshold ?? 0.02;
      this.hangoverMs = options.hangoverMs ?? 700;
      this.minSegmentMs = options.minSegmentMs ?? 250;
   }

   // One block of microphone samples, with the time since the call started.
   feed(samples: Float32Array, nowMs: number): void {
      if (samples.length === 0) return;
      let sum = 0;
      for (let i = 0; i < samples.length; i++) sum += samples[i] * samples[i];
      const loud = Math.sqrt(sum / samples.length) >= this.threshold;

      if (loud) {
         this.segmentStart ??= nowMs;
         this.lastLoud = nowMs;
      } else if (
         this.segmentStart !== null &&
         nowMs - this.lastLoud > this.hangoverMs
      ) {
         this.closeSegment();
      }
   }

   private closeSegment() {
      if (
         this.segmentStart !== null &&
         this.lastLoud - this.segmentStart >= this.minSegmentMs
      ) {
         this.segments.push({ start: this.segmentStart, end: this.lastLoud });
      }
      this.segmentStart = null;
   }

   // Everything the student said since the previous call, or null if nothing: used when a student's
   // turn is complete. Starts a new window.
   takeWindow(): SpeechWindow | null {
      this.closeSegment();
      const segments = this.segments;
      this.segments = [];
      if (segments.length === 0) return null;

      return {
         startMs: segments[0].start,
         endMs: segments[segments.length - 1].end,
         speechMs: segments.reduce((sum, s) => sum + (s.end - s.start), 0),
      };
   }
}
