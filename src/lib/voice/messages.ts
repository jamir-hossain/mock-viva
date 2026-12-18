// Text we send to the examiner during a call. Tested against Gemini Live on 2026-11-08: the model
// does not speak first by itself, and a bare keyword was read as "time is up" by one model and
// ignored by another, so the notice says what to do.

// Sent once after connecting, so the examiner greets the student and asks the first question.
export const START_NUDGE = 'The student has joined. Begin the session now.';

// Sent when one minute is left. Starts with the keyword the examiner instructions mention.
export const ONE_MINUTE_MESSAGE =
   'ONE_MINUTE_LEFT: one minute remains. Finish the current question, then close the session politely with a one-sentence recap.';
