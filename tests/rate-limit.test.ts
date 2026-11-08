import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const RateLimit = vi.hoisted(() => ({
  findOneAndUpdate: vi.fn(),
  findOne: vi.fn(),
  deleteMany: vi.fn(),
}));
vi.mock("@/models/rate-limit", () => ({ RateLimit }));
vi.mock("@/lib/db", () => ({ connectDb: vi.fn() }));

import {
  loginLimit,
  registerLimit,
  uploadLimit,
  clientIp,
  consumeRateLimit,
  isRateLimited,
  resetRateLimit,
} from "@/services/rate-limit/rate-limit";

const limit = { key: "k", max: 3, windowSec: 600 };
const NOW = Date.parse("2026-11-10T10:04:00Z");

beforeEach(() => vi.resetAllMocks());

describe("consumeRateLimit", () => {
  it("counts in a fixed window with one atomic upsert", async () => {
    RateLimit.findOneAndUpdate.mockResolvedValue({ count: 1 });
    await consumeRateLimit(limit, NOW);
    const [filter, update, options] = RateLimit.findOneAndUpdate.mock.calls[0];
    expect(filter).toEqual({
      key: "k",
      windowStart: new Date("2026-11-10T10:00:00Z"),
    });
    expect(update.$inc).toEqual({ count: 1 });
    expect(update.$setOnInsert.expiresAt).toEqual(
      new Date("2026-11-10T10:10:00Z"),
    );
    expect(options).toMatchObject({ upsert: true, returnDocument: "after" });
  });

  it("allows exactly `max` attempts, then 429 with the minutes left", async () => {
    RateLimit.findOneAndUpdate.mockResolvedValue({ count: 3 });
    await expect(consumeRateLimit(limit, NOW)).resolves.toBeUndefined();
    RateLimit.findOneAndUpdate.mockResolvedValue({ count: 4 });
    await expect(consumeRateLimit(limit, NOW)).rejects.toMatchObject({
      status: 429,
      code: "RATE_LIMITED",
      message: "Too many attempts. Try again in 6 minutes.",
    });
  });
});

describe("isRateLimited", () => {
  const found = (v: unknown) => ({ lean: () => Promise.resolve(v) });
  it("reads without counting", async () => {
    RateLimit.findOne.mockReturnValue(found({ count: 3 }));
    expect(await isRateLimited(limit, NOW)).toBe(true);
    RateLimit.findOne.mockReturnValue(found({ count: 2 }));
    expect(await isRateLimited(limit, NOW)).toBe(false);
    RateLimit.findOne.mockReturnValue(found(null));
    expect(await isRateLimited(limit, NOW)).toBe(false);
    expect(RateLimit.findOneAndUpdate).not.toHaveBeenCalled();
  });
});

it("resetRateLimit removes the counts of the key", async () => {
  await resetRateLimit("k");
  expect(RateLimit.deleteMany).toHaveBeenCalledWith({ key: "k" });
});

describe("clientIp", () => {
  it("uses the first forwarded address, then x-real-ip, then unknown", () => {
    expect(
      clientIp(new Headers({ "x-forwarded-for": "1.1.1.1, 2.2.2.2" })),
    ).toBe("1.1.1.1");
    expect(clientIp(new Headers({ "x-real-ip": "3.3.3.3" }))).toBe("3.3.3.3");
    expect(clientIp(new Headers())).toBe("unknown");
  });
});

describe("limits from the environment", () => {
  const saved = { ...process.env };
  afterEach(() => {
    process.env = { ...saved };
  });

  it("use the safe defaults when nothing is set", () => {
    delete process.env.REGISTER_LIMIT_PER_HOUR;
    delete process.env.LOGIN_LIMIT_PER_15_MIN;
    delete process.env.UPLOAD_LIMIT_PER_HOUR;
    expect(registerLimit("1.2.3.4")).toEqual({
      key: "register:1.2.3.4",
      max: 20,
      windowSec: 3600,
    });
    expect(loginLimit("A@B.co")).toEqual({
      key: "login:a@b.co",
      max: 10,
      windowSec: 900,
    });
    expect(uploadLimit("u1")).toEqual({
      key: "upload:u1",
      max: 20,
      windowSec: 3600,
    });
  });

  it("can be raised in .env, for example for a classroom behind one Docker address", () => {
    process.env.REGISTER_LIMIT_PER_HOUR = "500";
    expect(registerLimit("1.2.3.4").max).toBe(500);
  });

  it("a bad value never switches a limit off: it falls back to the default", () => {
    for (const bad of ["", "abc", "0", "-5", "2.5"]) {
      process.env.REGISTER_LIMIT_PER_HOUR = bad;
      expect(registerLimit("x").max, bad).toBe(20);
    }
  });
});
