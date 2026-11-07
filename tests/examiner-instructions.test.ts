import { describe, expect, it } from "vitest";
import { buildExaminerInstructions } from "@/lib/ai/prompts/examiner";

const session = {
  mode: "viva",
  language: "bn",
  durationSec: 600,
  persona: "friendly_examiner",
} as const;
const questions = [
  {
    topic: "Normalization",
    question: "What is normalization?",
    expectedPoints: ["SECRET POINT A", "B"],
  },
  {
    topic: "ACID",
    question: "What does ACID mean?",
    expectedPoints: ["C", "D"],
  },
];

describe("buildExaminerInstructions", () => {
  it("states the language, length, persona and the numbered questions", () => {
    const text = buildExaminerInstructions(session, questions);
    expect(text).toContain("friendly examiner conducting a viva");
    expect(text).toContain("Speak only in Bangla");
    expect(text).toContain("lasts 10 minutes");
    expect(text).toContain("1. [Normalization] What is normalization?");
    expect(text).toContain("2. [ACID] What does ACID mean?");
    expect(text).toContain("ONE_MINUTE_LEFT");
  });

  it("leaves the expected points out by default (they are the answers)", () => {
    expect(buildExaminerInstructions(session, questions)).not.toContain(
      "SECRET POINT A",
    );
  });

  it("includes them only when the caller opts in", () => {
    const text = buildExaminerInstructions(session, questions, {
      includeExpectedPoints: true,
    });
    expect(text).toContain("Key points to listen for: SECRET POINT A; B");
  });
});
