import { beforeEach, describe, expect, it, vi } from "vitest";

const User = vi.hoisted(() => ({ updateOne: vi.fn(), findById: vi.fn() }));
vi.mock("@/models/user", () => ({ User }));
vi.mock("@/lib/db", () => ({ connectDb: vi.fn() }));

import { assertMinutesFor } from "@/services/usage/assert-minutes-for";
import { currentPeriodStart } from "@/services/usage/current-period";
import { rollUsagePeriodIfNeeded } from "@/services/usage/roll-usage-period";

const d = (s: string) => new Date(s);

describe("currentPeriodStart", () => {
  it("keeps the start while the month has not passed", () => {
    expect(
      currentPeriodStart(d("2026-11-01T00:00:00Z"), d("2026-11-30T00:00:00Z")),
    ).toEqual(d("2026-11-01T00:00:00Z"));
  });

  it("moves forward by whole months, including several at once", () => {
    const start = currentPeriodStart(
      d("2026-01-15T00:00:00Z"),
      d("2026-04-20T00:00:00Z"),
    );
    expect(start.getMonth()).toBe(3); // April
    expect(start.getDate()).toBe(15);
  });
});

describe("rollUsagePeriodIfNeeded", () => {
  beforeEach(() => vi.resetAllMocks());

  it("does nothing inside the period", async () => {
    const user = {
      _id: "u1",
      periodStart: d("2026-11-01T00:00:00Z"),
      secondsUsedThisPeriod: 500,
    };
    expect(await rollUsagePeriodIfNeeded(user, d("2026-11-20T00:00:00Z"))).toBe(
      false,
    );
    expect(User.updateOne).not.toHaveBeenCalled();
    expect(user.secondsUsedThisPeriod).toBe(500);
  });

  it("resets usage when a month has passed, guarded by the old periodStart", async () => {
    const old = d("2026-10-01T00:00:00Z");
    const user = { _id: "u1", periodStart: old, secondsUsedThisPeriod: 500 };
    expect(await rollUsagePeriodIfNeeded(user, d("2026-11-05T00:00:00Z"))).toBe(
      true,
    );
    expect(User.updateOne).toHaveBeenCalledWith(
      { _id: "u1", periodStart: old },
      { $set: { periodStart: user.periodStart, secondsUsedThisPeriod: 0 } },
    );
    expect(user.secondsUsedThisPeriod).toBe(0);
    expect(user.periodStart.getMonth()).toBe(10); // November
  });
});

describe("assertMinutesFor", () => {
  const user = (over = {}) => ({
    _id: "u1",
    monthlyMinuteAllowance: 10,
    secondsUsedThisPeriod: 0,
    periodStart: new Date(),
    ...over,
  });
  beforeEach(() => vi.resetAllMocks());

  it("passes when enough seconds are left", async () => {
    User.findById.mockResolvedValue(user({ secondsUsedThisPeriod: 300 }));
    await expect(assertMinutesFor("u1", 300)).resolves.toBeUndefined();
  });

  it("returns 402 NO_MINUTES_LEFT when not enough are left", async () => {
    User.findById.mockResolvedValue(user({ secondsUsedThisPeriod: 301 }));
    await expect(assertMinutesFor("u1", 300)).rejects.toMatchObject({
      status: 402,
      code: "NO_MINUTES_LEFT",
    });
  });

  it("counts a finished period as reset", async () => {
    User.findById.mockResolvedValue(
      user({
        secondsUsedThisPeriod: 99999,
        periodStart: d("2020-01-01T00:00:00Z"),
      }),
    );
    await expect(assertMinutesFor("u1", 600)).resolves.toBeUndefined();
  });

  it("404s for an unknown user", async () => {
    User.findById.mockResolvedValue(null);
    await expect(assertMinutesFor("u1", 300)).rejects.toMatchObject({
      status: 404,
    });
  });
});
