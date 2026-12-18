import { describe, expect, it } from "vitest";
import { SpeechActivityTracker } from "@/lib/voice/speech-activity";
import { TurnAssembler } from "@/lib/voice/turn-assembler";
import { calculateSpeakingMetrics } from "@/lib/speaking";

const block = (level: number) => new Float32Array(128).fill(level);
const LOUD = block(0.2);
const QUIET = block(0.001);

// Feeds one block every 10 ms from `from` to `to` (ms).
function play(
  tracker: SpeechActivityTracker,
  level: Float32Array,
  from: number,
  to: number,
) {
  for (let t = from; t < to; t += 10) tracker.feed(level, t);
}

describe("SpeechActivityTracker", () => {
  it("finds when the student started and stopped speaking", () => {
    const tracker = new SpeechActivityTracker();
    play(tracker, QUIET, 0, 2000);
    play(tracker, LOUD, 2000, 6000);
    play(tracker, QUIET, 6000, 8000);
    const window = tracker.takeWindow();
    expect(window?.startMs).toBe(2000);
    expect(window?.endMs).toBeGreaterThanOrEqual(5990);
    expect(window?.endMs).toBeLessThanOrEqual(6000);
    expect(window?.speechMs).toBeGreaterThan(3900);
  });

  it("keeps a short pause between words inside the phrase", () => {
    const tracker = new SpeechActivityTracker();
    play(tracker, LOUD, 1000, 2500);
    play(tracker, QUIET, 2500, 3000); // half a second: shorter than the 0.7 s hangover
    play(tracker, LOUD, 3000, 4500);
    play(tracker, QUIET, 4500, 6000);
    const window = tracker.takeWindow()!;
    expect(window.startMs).toBe(1000);
    expect(window.endMs).toBeGreaterThanOrEqual(4490);
    // One phrase from 1.0 s to 4.5 s.
    expect(window.speechMs).toBeGreaterThan(3400);
  });

  it("a longer silence ends the phrase and is not counted as speaking time", () => {
    const tracker = new SpeechActivityTracker();
    play(tracker, LOUD, 1000, 2500); // 1.5 s
    play(tracker, QUIET, 2500, 4000); // 1.5 s of thinking: longer than the hangover
    play(tracker, LOUD, 4000, 5500); // 1.5 s
    play(tracker, QUIET, 5500, 7000);
    const window = tracker.takeWindow()!;
    expect(window.startMs).toBe(1000);
    expect(window.endMs).toBeGreaterThanOrEqual(5490); // the answer spans 4.5 s
    expect(window.speechMs).toBeGreaterThan(2900);
    expect(window.speechMs).toBeLessThan(3100); // but only 3 s of it was speech
  });

  it("ignores a click or a cough and room noise", () => {
    const tracker = new SpeechActivityTracker();
    play(tracker, QUIET, 0, 3000);
    play(tracker, LOUD, 3000, 3100); // 100 ms: shorter than a sound that could be a word
    play(tracker, QUIET, 3100, 6000);
    expect(tracker.takeWindow()).toBeNull();
  });

  it("starts a new window after each take, so one answer's speech never leaks into the next", () => {
    const tracker = new SpeechActivityTracker();
    play(tracker, LOUD, 1000, 3000);
    play(tracker, QUIET, 3000, 4000);
    expect(tracker.takeWindow()?.startMs).toBe(1000);
    play(tracker, LOUD, 9000, 10_500);
    play(tracker, QUIET, 10_500, 12_000);
    const second = tracker.takeWindow()!;
    expect(second.startMs).toBe(9000);
    expect(tracker.takeWindow()).toBeNull();
  });

  it("closes a phrase that is still going when the window is taken", () => {
    const tracker = new SpeechActivityTracker();
    play(tracker, LOUD, 5000, 7000);
    expect(tracker.takeWindow()).toMatchObject({ startMs: 5000 });
  });

  it("ignores an empty block", () => {
    const tracker = new SpeechActivityTracker();
    tracker.feed(new Float32Array(0), 100);
    expect(tracker.takeWindow()).toBeNull();
  });
});

describe("student turns use the real speech time", () => {
  function setup() {
    let t = 0;
    const turns: { speaker: string; startedAtMs: number; endedAtMs: number }[] =
      [];
    const tracker = new SpeechActivityTracker();
    const a = new TurnAssembler(
      () => t,
      (turn) => turns.push(turn),
      () => {},
      () => tracker.takeWindow(),
    );

    return { a, turns, tracker, at: (ms: number) => (t = ms) };
  }

  it("the shape of the real call: the transcript arrives 16 s after the question, when the student had already finished", () => {
    const { a, turns, tracker, at } = setup();
    at(3231);
    a.output("What is a vector?");
    a.turnComplete();
    // The student thought for 10 s, then spoke from 14 s to 20 s; the transcript arrived at 20.66 s.
    play(tracker, QUIET, 4059, 14_000);
    play(tracker, LOUD, 14_000, 20_000);
    play(tracker, QUIET, 20_000, 21_000);
    at(20_659);
    a.input("A vector is an arrow with a direction.");
    at(21_207);
    a.output("Good."); // the examiner starts: the student's turn closes here

    const student = turns.find((x) => x.speaker === "student")!;
    expect(student.startedAtMs).toBe(14_000); // not 20659
    expect(student.endedAtMs).toBeGreaterThan(19_900);
    expect(student.endedAtMs - student.startedAtMs).toBeGreaterThan(5000); // it has a duration now
  });

  it("without speech information a turn keeps the arrival time, as before", () => {
    let t = 0;
    const turns: { startedAtMs: number; endedAtMs: number }[] = [];
    const a = new TurnAssembler(
      () => t,
      (x) => turns.push(x),
      () => {},
    );
    t = 5000;
    a.input("Answer");
    t = 6000;
    a.output("Next");
    expect(turns[0]).toMatchObject({ startedAtMs: 5000, endedAtMs: 5000 });
  });

  it("with real timing the pace and the pause are measured correctly (and the old stamps could not)", () => {
    const words = (n: number) =>
      Array.from({ length: n }, (_, i) => `w${i}`).join(" ");
    const { a, turns, tracker, at } = setup();
    at(1000);
    a.output(words(5)); // about 2 s of speech: ends near 3 s
    a.turnComplete();
    play(tracker, QUIET, 1000, 10_000);
    play(tracker, LOUD, 10_000, 40_000); // answers for 30 s
    play(tracker, QUIET, 40_000, 41_000);
    at(40_300);
    a.input(words(60)); // 60 words in 30 s = 120 words a minute
    at(41_000);
    a.output("Next question");
    const metrics = calculateSpeakingMetrics(
      turns
        .map((x) => ({
          ...x,
          speaker: x.speaker as "examiner" | "student",
          text: "",
        }))
        .map((x, i) => ({
          ...x,
          text: i === 1 ? words(60) : words(5),
        })),
    );
    expect(metrics?.wordsPerMinute).toBeGreaterThanOrEqual(115);
    expect(metrics?.wordsPerMinute).toBeLessThanOrEqual(125);
    // 10 s before the answer minus about 2 s of examiner speech = a long pause
    expect(metrics?.longPauseCount).toBe(1);
  });
});
