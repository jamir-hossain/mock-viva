import { describe, expect, it } from "vitest";
import {
  durationSecSchema,
  objectIdSchema,
  transcriptTurnSchema,
} from "@/lib/validation/shared";

describe("shared validation", () => {
  it("accepts only the three allowed durations", () => {
    expect(durationSecSchema.parse(600)).toBe(600);
    expect(durationSecSchema.safeParse(450).success).toBe(false);
  });

  it("rejects malformed object ids", () => {
    expect(objectIdSchema.safeParse("abc").success).toBe(false);
    expect(objectIdSchema.safeParse("507f1f77bcf86cd799439011").success).toBe(
      true,
    );
  });

  it("rejects empty or oversized turn text", () => {
    const base = { seq: 0, speaker: "student", startedAtMs: 0, endedAtMs: 10 };
    expect(transcriptTurnSchema.safeParse({ ...base, text: "" }).success).toBe(
      false,
    );
    expect(
      transcriptTurnSchema.safeParse({ ...base, text: "x".repeat(4001) })
        .success,
    ).toBe(false);
    expect(
      transcriptTurnSchema.safeParse({ ...base, text: "hi" }).success,
    ).toBe(true);
  });
});
