import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const User = vi.hoisted(() => ({
  exists: vi.fn(),
  create: vi.fn(),
  findOne: vi.fn(),
  findById: vi.fn(),
  updateOne: vi.fn(),
}));
vi.mock("@/models/user", () => ({ User }));
const rl = vi.hoisted(() => ({
  consume: vi.fn(),
  isLimited: vi.fn(),
  reset: vi.fn(),
}));
vi.mock("@/services/rate-limit/rate-limit", async (importOriginal) => ({
  ...(await importOriginal<
    typeof import("@/services/rate-limit/rate-limit")
  >()),
  consumeRateLimit: rl.consume,
  isRateLimited: rl.isLimited,
  resetRateLimit: rl.reset,
}));
vi.mock("@/lib/db", () => ({ connectDb: vi.fn() }));

import { ApiError } from "@/lib/errors";
import { hashPassword } from "@/services/auth/password";
import { registerUser } from "@/services/auth/register-user";
import { verifyCredentials } from "@/services/auth/verify-credentials";
import { getMe } from "@/services/users/get-me";
import { updateMe } from "@/services/users/update-me";

const input = {
  name: "Ann",
  email: "ann@example.com",
  password: "password123",
};

beforeEach(() => vi.resetAllMocks());

describe("registerUser", () => {
  it("creates a user with a hashed password and returns no hash", async () => {
    User.exists.mockResolvedValue(null);
    User.create.mockImplementation(async (d) => ({
      _id: { toString: () => "u1" },
      ...d,
    }));
    const out = await registerUser(input);
    expect(out).toEqual({ id: "u1", name: "Ann", email: "ann@example.com" });
    const saved = User.create.mock.calls[0][0];
    expect(saved.passwordHash).not.toBe(input.password);
    expect(saved.passwordHash).toMatch(/^\$2[aby]\$/);
  });

  it("returns 409 EMAIL_TAKEN for an existing email", async () => {
    User.exists.mockResolvedValue({ _id: "x" });
    await expect(registerUser(input)).rejects.toMatchObject({
      status: 409,
      code: "EMAIL_TAKEN",
    });
  });

  it("maps a duplicate-key race to 409", async () => {
    User.exists.mockResolvedValue(null);
    User.create.mockRejectedValue({ code: 11000 });
    await expect(registerUser(input)).rejects.toMatchObject({ status: 409 });
  });
});

describe("verifyCredentials", () => {
  const login = { email: "ann@example.com", password: "password123" };
  const make = async (over = {}) => ({
    _id: { toString: () => "u1" },
    name: "Ann",
    email: login.email,
    role: "student",
    isDisabled: false,
    passwordHash: await hashPassword(login.password),
    ...over,
  });

  it("returns the user for correct credentials", async () => {
    User.findOne.mockResolvedValue(await make());
    expect(await verifyCredentials(login)).toEqual({
      id: "u1",
      name: "Ann",
      email: login.email,
      role: "student",
    });
  });

  it("returns null for a wrong password, unknown email, or disabled account", async () => {
    User.findOne.mockResolvedValue(await make());
    expect(
      await verifyCredentials({ ...login, password: "wrong-password" }),
    ).toBeNull();
    User.findOne.mockResolvedValue(null);
    expect(await verifyCredentials(login)).toBeNull();
    User.findOne.mockResolvedValue(await make({ isDisabled: true }));
    expect(await verifyCredentials(login)).toBeNull();
  });

  it("counts every attempt per email and clears the count after a success", async () => {
    User.findOne.mockResolvedValue(await make());
    await verifyCredentials({ ...login, email: "Ann@Example.com" });
    expect(rl.consume).toHaveBeenCalledWith(
      expect.objectContaining({ key: "login:ann@example.com" }),
    );
    expect(rl.reset).toHaveBeenCalledWith("login:ann@example.com");

    rl.reset.mockClear();
    await verifyCredentials({ ...login, password: "wrong-password" });
    expect(rl.reset).not.toHaveBeenCalled();
  });

  it("returns null without even checking the password once the limit is reached", async () => {
    rl.consume.mockRejectedValue(new ApiError(429, "RATE_LIMITED", "Too many"));
    expect(await verifyCredentials(login)).toBeNull();
    expect(User.findOne).not.toHaveBeenCalled();
  });
});

describe("getMe / updateMe", () => {
  // The usage period depends on the current date, so pin it.
  beforeEach(() =>
    vi.useFakeTimers({
      toFake: ["Date"],
      now: new Date("2026-11-10T00:00:00Z"),
    }),
  );
  afterEach(() => vi.useRealTimers());

  const doc = () => ({
    _id: { toString: () => "u1" },
    name: "Ann",
    email: "ann@example.com",
    role: "student",
    preferredLanguage: "en",
    passwordHash: "secret-hash",
    monthlyMinuteAllowance: 60,
    secondsUsedThisPeriod: 600,
    periodStart: new Date("2026-11-01T00:00:00Z"),
    save: vi.fn(),
  });

  it("returns a DTO with minutes left and no passwordHash", async () => {
    User.findById.mockResolvedValue(doc());
    const me = await getMe("u1");
    expect(me.minutesLeft).toBe(50);
    expect(me).not.toHaveProperty("passwordHash");
  });

  it("404s for a missing user", async () => {
    User.findById.mockResolvedValue(null);
    await expect(getMe("u1")).rejects.toBeInstanceOf(ApiError);
    await expect(updateMe("u1", { name: "Bo" })).rejects.toMatchObject({
      status: 404,
    });
  });

  it("updates only the provided fields", async () => {
    const d = doc();
    User.findById.mockResolvedValue(d);
    const me = await updateMe("u1", { preferredLanguage: "bn" });
    expect(d.save).toHaveBeenCalled();
    expect(me.preferredLanguage).toBe("bn");
    expect(me.name).toBe("Ann");
  });
});
