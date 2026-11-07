import { describe, expect, it } from "vitest";
import { SESSION_STATUSES } from "@/lib/constants";
import { assertTransition, canTransition } from "@/services/sessions/status";

describe("session status rules", () => {
  const allowed: [string, string][] = [
    ["planning", "ready"],
    ["planning", "failed"],
    ["ready", "live"],
    ["ready", "cancelled"],
    ["live", "evaluating"],
    ["evaluating", "completed"],
    ["evaluating", "failed"],
    ["failed", "evaluating"],
  ];

  it("allows exactly the transitions in the data model and no others", () => {
    for (const from of SESSION_STATUSES) {
      for (const to of SESSION_STATUSES) {
        const expected = allowed.some(([a, b]) => a === from && b === to);
        expect(canTransition(from, to), `${from} -> ${to}`).toBe(expected);
      }
    }
  });

  it("rejects with 409 INVALID_STATUS", () => {
    expect(() => assertTransition("completed", "live")).toThrowError(
      expect.objectContaining({ status: 409, code: "INVALID_STATUS" }),
    );
    expect(() => assertTransition("ready", "live")).not.toThrow();
  });
});
