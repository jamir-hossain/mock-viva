import { describe, expect, it } from "vitest";
import {
  isUnclearTranscript,
  withoutUnclearTurns,
} from "@/lib/transcript-quality";

describe("isUnclearTranscript", () => {
  it("flags the real fragments from a Bangla call: a tiny Latin fragment and Devanagari (Hindi)", () => {
    for (const text of ["el", "हे", "जी, ठीक है।", "..."]) {
      expect(isUnclearTranscript(text, "bn"), text).toBe(true);
    }
  });

  it("keeps real Bangla, mixed Bangla and English, and short Bangla replies", () => {
    for (const text of [
      "ভেক্টর বলতে সাধারণত নির্দিষ্ট কিছু সংখ্যাকে বুঝানো হয়।",
      "Euclidean norm বলতে মূলত দূরত্ব বোঝায়",
      "না",
      "হ্যাঁ",
      "জি, বুঝতে পারছি।",
      "ok",
      "NumPy",
    ]) {
      expect(isUnclearTranscript(text, "bn"), text).toBe(false);
    }
  });

  it("for English, flags text with no Latin letters and tiny non-words, and keeps real replies", () => {
    expect(isUnclearTranscript("ঠিক আছে", "en")).toBe(true);
    expect(isUnclearTranscript("el", "en")).toBe(true);
    expect(isUnclearTranscript("12", "en")).toBe(true);
    for (const text of ["no", "yes", "um", "It is a table", "I don't know"]) {
      expect(isUnclearTranscript(text, "en"), text).toBe(false);
    }
  });
});

describe("withoutUnclearTurns", () => {
  it("drops unclear student turns only; the examiner is never judged", () => {
    const turns = [
      { speaker: "examiner" as const, text: "जी" },
      { speaker: "student" as const, text: "जी" },
      { speaker: "student" as const, text: "ভেক্টর একটি তীর" },
    ];
    expect(withoutUnclearTurns(turns, "bn").map((t) => t.speaker)).toEqual([
      "examiner",
      "student",
    ]);
  });
});
