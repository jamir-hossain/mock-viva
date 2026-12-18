import type { SpeechWindow } from './speech-activity';
import type { TranscriptTurn } from './types';

type Speaker = TranscriptTurn['speaker'];
type FinishedTurn = TranscriptTurn & { seq: number };

// Voice APIs send the transcript in small pieces, for both speakers, without turn boundaries.
// This joins the pieces into whole turns: a turn ends when the other person starts talking, when
// the examiner finishes (turnComplete) or when the examiner is interrupted.
export class TurnAssembler {
   private seq = 0;
   private current: {
      speaker: Speaker;
      text: string;
      startedAtMs: number;
   } | null = null;
   private lastActivityMs = 0;

   constructor(
      private now: () => number, // ms since the call started
      private onTurn: (turn: FinishedTurn) => void,
      private onPartial: (speaker: Speaker, text: string) => void,
      // When the student really spoke, if the browser can tell (see speech-activity.ts). Without it a
      // student turn is stamped with the moment its transcript arrived, which is after they finished.
      private studentSpeech?: () => SpeechWindow | null,
   ) {}

   input(text: string) {
      this.add('student', text);
   }

   output(text: string) {
      this.add('examiner', text);
   }

   turnComplete() {
      if (this.current?.speaker === 'examiner') this.finish();
   }

   interrupted() {
      if (this.current?.speaker === 'examiner') this.finish();
   }

   // Closes whatever is still open, for example when the call ends mid-sentence.
   flush() {
      this.finish();
   }

   private add(speaker: Speaker, text: string) {
      if (!text) return;
      const at = this.now();

      if (this.current && this.current.speaker !== speaker) this.finish();
      this.current ??= { speaker, text: '', startedAtMs: at };
      this.current.text += text;
      this.lastActivityMs = at;
      this.onPartial(speaker, this.current.text.trim());
   }

   private finish() {
      const turn = this.current;
      this.current = null;
      // Taken for every student turn, even one that turns out empty, so its speech never leaks into the next turn.
      const spoken =
         turn?.speaker === 'student' ? this.studentSpeech?.() : null;
      const text = turn?.text.trim();

      if (!turn || !text) return;
      this.onTurn({
         seq: this.seq++,
         speaker: turn.speaker,
         // The server limits a turn to 4,000 characters; a longer one is cut rather than rejected.
         text: text.slice(0, 4000),
         startedAtMs: spoken?.startMs ?? turn.startedAtMs,
         endedAtMs: spoken
            ? Math.max(spoken.startMs, spoken.endMs)
            : Math.max(turn.startedAtMs, this.lastActivityMs),
      });
   }
}
