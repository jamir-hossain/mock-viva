import { describe, expect, it } from "vitest";
import {
  base64ToFloat32,
  floatToInt16,
  int16ToBase64,
} from "@/lib/voice/audio";
import { TurnAssembler } from "@/lib/voice/turn-assembler";
import { formatClock } from "@/lib/call/format";

describe("audio helpers", () => {
  it("converts float samples to 16-bit and clamps out-of-range values", () => {
    const out = floatToInt16(new Float32Array([0, 0.5, -0.5, 1, -1, 1.7, -3]));
    expect(Array.from(out)).toEqual([
      0, 16383, -16384, 32767, -32768, 32767, -32768,
    ]);
  });

  it("round-trips samples through base64 (little-endian 16-bit)", () => {
    const original = new Float32Array([0, 0.25, -0.25, 0.9, -0.9]);
    const decoded = base64ToFloat32(int16ToBase64(floatToInt16(original)));
    expect(decoded).toHaveLength(original.length);
    original.forEach((v, i) => expect(decoded[i]).toBeCloseTo(v, 3));
  });

  it("encodes known bytes exactly", () => {
    // 0x0100 little-endian = bytes 00 01 -> 'AAE='
    expect(int16ToBase64(new Int16Array([256]))).toBe("AAE=");
    expect(base64ToFloat32("AAE=")[0]).toBeCloseTo(256 / 32768, 6);
  });

  it("handles a large buffer without a stack overflow", () => {
    const big = new Int16Array(200_000).fill(1000);
    expect(base64ToFloat32(int16ToBase64(big))).toHaveLength(200_000);
  });

  it("ignores a stray odd byte", () => {
    expect(base64ToFloat32(btoa("\x00\x01\x02"))).toHaveLength(1);
  });
});

describe("formatClock", () => {
  it("formats minutes and padded seconds, never negative", () => {
    expect(formatClock(247)).toBe("4:07");
    expect(formatClock(60)).toBe("1:00");
    expect(formatClock(0)).toBe("0:00");
    expect(formatClock(-5)).toBe("0:00");
    expect(formatClock(1200)).toBe("20:00");
  });
});

describe("TurnAssembler", () => {
  function setup() {
    let t = 0;
    const turns: unknown[] = [];
    const partials: [string, string][] = [];
    const a = new TurnAssembler(
      () => t,
      (turn) => turns.push(turn),
      (s, text) => partials.push([s, text]),
    );

    return { a, turns, partials, at: (ms: number) => (t = ms) };
  }

  it("joins transcript pieces into one turn per speaker, in order, with increasing seq", () => {
    const { a, turns, at } = setup();
    at(1000);
    a.output("What is ");
    at(1500);
    a.output("normalization?");
    a.turnComplete();
    at(3000);
    a.input("It reduces ");
    at(4000);
    a.input("redundancy.");
    at(5000);
    a.output("Good."); // the examiner speaking closes the student's turn
    a.turnComplete();
    expect(turns).toEqual([
      {
        seq: 0,
        speaker: "examiner",
        text: "What is normalization?",
        startedAtMs: 1000,
        endedAtMs: 1500,
      },
      {
        seq: 1,
        speaker: "student",
        text: "It reduces redundancy.",
        startedAtMs: 3000,
        endedAtMs: 4000,
      },
      {
        seq: 2,
        speaker: "examiner",
        text: "Good.",
        startedAtMs: 5000,
        endedAtMs: 5000,
      },
    ]);
  });

  it("reports the growing text as a partial caption", () => {
    const { a, partials } = setup();
    a.input("Hello");
    a.input(" there");
    expect(partials).toEqual([
      ["student", "Hello"],
      ["student", "Hello there"],
    ]);
  });

  it("ends the examiner's turn when interrupted, but not the student's", () => {
    const { a, turns } = setup();
    a.output("Let me explain");
    a.interrupted();
    a.input("Wait");
    a.interrupted(); // nothing to close: the student is speaking
    expect(turns).toHaveLength(1);
    a.flush();
    expect(turns).toHaveLength(2);
  });

  it("flush closes an open turn and ignores empty text", () => {
    const { a, turns } = setup();
    a.input("   ");
    a.output("");
    a.flush();
    expect(turns).toHaveLength(0);
    a.output("Last words");
    a.flush();
    expect(turns).toEqual([expect.objectContaining({ text: "Last words" })]);
  });

  it("cuts a turn longer than the server limit instead of losing it", () => {
    const { a, turns } = setup();
    a.output("x".repeat(5000));
    a.flush();
    expect((turns[0] as { text: string }).text).toHaveLength(4000);
  });
});
