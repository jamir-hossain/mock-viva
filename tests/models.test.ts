import { describe, expect, it } from "vitest";
import { Session } from "@/models/session";
import { Turn } from "@/models/turn";
import { User } from "@/models/user";

// Schema-level checks only; no database connection needed.
describe("model schemas", () => {
  it("rejects an invalid session duration and status", async () => {
    const err = await new Session({
      mode: "viva",
      language: "en",
      durationSec: 450,
      status: "nope",
    })
      .validate()
      .then(
        () => undefined,
        (e) => e,
      );
    expect(err?.errors.durationSec).toBeDefined();
    expect(err?.errors.status).toBeDefined();
  });

  it("defaults a new session to planning", async () => {
    const s = new Session({
      userId: "507f1f77bcf86cd799439011",
      mode: "viva",
      language: "bn",
      durationSec: 300,
    });
    expect(s.status).toBe("planning");
    await expect(s.validate()).resolves.toBeUndefined();
  });

  it("lowercases user email and defaults role to student", () => {
    const u = new User({
      name: "Ann",
      email: "ANN@Example.com",
      passwordHash: "x",
    });
    expect(u.email).toBe("ann@example.com");
    expect(u.role).toBe("student");
  });

  it("declares a unique index on turns (sessionId, seq)", () => {
    const hit = Turn.schema
      .indexes()
      .find(([f]) => "seq" in f && "sessionId" in f);
    expect(hit?.[1]?.unique).toBe(true);
  });
});
