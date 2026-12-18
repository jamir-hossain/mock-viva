import { personaFor } from '@/lib/personas';

type ExaminerSession = {
   mode: 'viva' | 'interview';
   language: 'en' | 'bn';
   durationSec: number;
   persona: string;
};

type ExaminerQuestion = {
   topic: string;
   question: string;
   expectedPoints: string[];
};

const LANGUAGE_NAMES = { en: 'English', bn: 'Bangla' } as const;

// Builds the live examiner's instructions from the plan (docs/dev-plan/04-voice-and-ai.md).
// expectedPoints are effectively the answers, so they are left out unless the caller has confirmed
// that the voice provider keeps the instructions on the server (CLAUDE.md rule 5).
export function buildExaminerInstructions(
   session: ExaminerSession,
   questions: ExaminerQuestion[],
   options: { includeExpectedPoints?: boolean } = {},
): string {
   const language = LANGUAGE_NAMES[session.language];
   const minutes = Math.round(session.durationSec / 60);
   const persona = personaFor(session.persona);

   const list = questions
      .map((q, i) => {
         const lines = [`${i + 1}. [${q.topic}] ${q.question}`];

         if (options.includeExpectedPoints) {
            lines.push(
               `   Key points to listen for: ${q.expectedPoints.join('; ')}`,
            );
         }

         return lines.join('\n');
      })
      .join('\n');

   return [
      `You are a ${persona.phrase} conducting a ${session.mode} practice session with a university student.`,
      `Speak only in ${language}. Keep technical terms in English if the student uses them.`,
      `The session lasts ${minutes} minutes.`,
      '',
      'How to behave:',
      '- Greet the student in one short sentence, then ask the first question.',
      '- Ask one question at a time. Keep each turn under 3 sentences.',
      '- Wait for the student to finish. Do not lecture or give long explanations.',
      '- If an answer is partly correct or wrong, ask one neutral follow-up question about the missing part, then move on. Do not state the missing part or the correct answer yourself and do not correct the student: the report explains it afterwards.',
      "- If the student says they don't know, you may give a one-line hint once (never the full answer), then move on.",
      '- If you hear only a very short sound, a cough, breathing or unclear audio, do not react as if you had been answered: stay quiet for a moment. If it stays unclear, ask once, politely, for the student to repeat. Never say an answer was good, right or fine unless the student actually gave it.',
      '- Never tell the student their score. You may say "okay" or "good" briefly.',
      "- Stay within the topics below. If the student asks about something else, say it is outside this session's material and return to the questions.",
      '- When you receive the message "ONE_MINUTE_LEFT", finish the current question, then close politely with a one-sentence recap.',
      '',
      'Your style (it changes your tone only, never what counts as a correct answer):',
      ...persona.style.map((line) => `- ${line}`),
      '',
      'Questions, in order:',
      list,
   ].join('\n');
}
