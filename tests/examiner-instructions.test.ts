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

  it("each persona changes the style lines but keeps the rules and the scoring untouched", () => {
    const styles = (
      [
        "friendly_examiner",
        "strict_professor",
        "technical_lead",
        "hr_interviewer",
      ] as const
    ).map((persona) =>
      buildExaminerInstructions({ ...session, persona }, questions),
    );
    expect(new Set(styles).size).toBe(4);
    expect(styles[1]).toContain("strict professor conducting a viva");
    expect(styles[1]).toContain("Do not praise");
    expect(styles[3]).toContain("HR interviewer conducting a viva");
    for (const text of styles) {
      expect(text).toContain(
        "it changes your tone only, never what counts as a correct answer",
      );
      expect(text).toContain("Never tell the student their score");
      expect(text).toContain("ONE_MINUTE_LEFT");
    }
  });

  it("falls back to the friendly examiner for an unknown stored persona", () => {
    const text = buildExaminerInstructions(
      { ...session, persona: "removed_persona" as never },
      questions,
    );
    expect(text).toContain("friendly examiner conducting a viva");
  });

  it("keeps the examiner from giving away answers and from reacting to noise (found in a real call)", () => {
    const text = buildExaminerInstructions(session, questions);
    expect(text).toContain(
      "Do not state the missing part or the correct answer yourself",
    );
    expect(text).toContain("never the full answer");
    expect(text).toMatch(
      /very short sound, a cough, breathing or unclear audio/,
    );
    expect(text).toContain(
      "Never say an answer was good, right or fine unless the student actually gave it",
    );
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
