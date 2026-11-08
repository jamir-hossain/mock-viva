import { describe, expect, it } from "vitest";
import {
  calculateSpeakingMetrics,
  countFillers,
  speakingTips,
  type TimedTurn,
} from "@/lib/speaking";

const t = (
  speaker: TimedTurn["speaker"],
  text: string,
  startedAtMs: number,
  endedAtMs: number,
): TimedTurn => ({ speaker, text, startedAtMs, endedAtMs });

describe("countFillers", () => {
  it("counts fillers but not the same words used normally", () => {
    expect(
      countFillers("Um, well, uh, it is, like, a table. I like databases."),
    ).toBe(3);
    expect(countFillers("You know, I mean, it works")).toBe(2);
    expect(countFillers("Plain answer with nothing extra")).toBe(0);
  });
  it("counts Bangla words whole, vowel signs included (they are marks, not letters)", () => {
    const m = calculateSpeakingMetrics([
      {
        speaker: "student",
        text: "আমি একটি টেবিল তৈরি করেছি এবং এতে তথ্য রেখেছি আর এটি ঠিকভাবে কাজ করে",
        startedAtMs: 0,
        endedAtMs: 6000,
      },
    ]);
    // 14 Bangla words in 6 seconds = 140 a minute; splitting at the vowel signs would give far more
    expect(m?.wordsPerMinute).toBe(140);
  });

  it("counts common Bangla fillers", () => {
    expect(countFillers("মানে এটা ইয়ে একটা টেবিল")).toBe(2);
  });
});

describe("calculateSpeakingMetrics", () => {
  const words = (n: number) =>
    Array.from({ length: n }, (_, i) => `w${i}`).join(" ");

  it("is null when the student never spoke", () => {
    expect(
      calculateSpeakingMetrics([t("examiner", "Hello", 0, 500)]),
    ).toBeNull();
  });

  it("works out the pace from the words and the time the student spoke", () => {
    // 60 words in 30 seconds = 120 words a minute
    const m = calculateSpeakingMetrics([
      t("examiner", "Question?", 0, 1000),
      t("student", words(60), 2000, 32_000),
    ]);
    expect(m?.wordsPerMinute).toBe(120);
  });

  it("gives no pace for too little speech or an impossible burst", () => {
    expect(
      calculateSpeakingMetrics([t("student", words(5), 0, 2000)])
        ?.wordsPerMinute,
    ).toBeNull();
    // 100 words in 6 seconds = 1000 a minute: pieces arrived in one burst, so the time is not real
    expect(
      calculateSpeakingMetrics([t("student", words(100), 0, 6000)])
        ?.wordsPerMinute,
    ).toBeNull();
  });

  it("counts a long pause before an answer, using the estimated length of the examiner's speech", () => {
    const question = words(25); // about 10 seconds of speech
    // The transcript of the question finished at 1 s, but it is still being spoken until about 10 s.
    const prompt = calculateSpeakingMetrics([
      t("examiner", question, 0, 1000),
      t(
        "student",
        "answer one two three four five six seven eight nine ten",
        12_000,
        22_000,
      ),
    ]);
    expect(prompt?.longPauseCount).toBe(0); // 12 s - 10 s = 2 s of silence

    const slow = calculateSpeakingMetrics([
      t("examiner", question, 0, 1000),
      t(
        "student",
        "answer one two three four five six seven eight nine ten",
        20_000,
        30_000,
      ),
    ]);
    expect(slow?.longPauseCount).toBe(1); // 20 s - 10 s = 10 s of silence
  });

  it("only measures the silence after the examiner, not between other turns", () => {
    const m = calculateSpeakingMetrics([
      t("student", words(12), 0, 8000),
      t("student", words(12), 60_000, 68_000),
    ]);
    expect(m?.longPauseCount).toBe(0);
  });
});

describe("speakingTips", () => {
  it("describes slow, good and fast pace and explains a missing pace", () => {
    const pace = (wordsPerMinute: number | null) =>
      speakingTips({
        wordsPerMinute,
        fillerWordCount: 0,
        longPauseCount: 0,
      })[0];
    expect(pace(80).tip).toMatch(/slow/i);
    expect(pace(130).tip).toMatch(/comfortable/i);
    expect(pace(190).tip).toMatch(/fast/i);
    expect(pace(null).value).toBe("Not enough speech");
  });

  it("gives a tip for fillers and pauses at each level", () => {
    const tips = (fillerWordCount: number, longPauseCount: number) =>
      speakingTips({ wordsPerMinute: 130, fillerWordCount, longPauseCount });
    expect(tips(0, 0)[1].tip).toMatch(/clean/i);
    expect(tips(3, 0)[1].tip).toMatch(/few/i);
    expect(tips(9, 0)[1].tip).toMatch(/many/i);
    expect(tips(0, 0)[2].tip).toMatch(/promptly/i);
    expect(tips(0, 2)[2].tip).toMatch(/waited/i);
  });
});
