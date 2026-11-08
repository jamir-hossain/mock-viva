import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/errors";

const requireUser = vi.hoisted(() => vi.fn());
const registerUser = vi.hoisted(() => vi.fn());
const getMe = vi.hoisted(() => vi.fn());
const updateMe = vi.hoisted(() => vi.fn());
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
vi.mock("@/lib/auth", () => ({ requireUser }));
vi.mock("@/services/auth/register-user", () => ({ registerUser }));
vi.mock("@/services/users/get-me", () => ({ getMe }));
vi.mock("@/services/users/update-me", () => ({ updateMe }));

import { GET, PATCH } from "@/app/api/me/route";
import { POST as register } from "@/app/api/auth/register/route";

const json = (body: unknown) =>
  new Request("http://localhost/x", {
    method: "POST",
    body: JSON.stringify(body),
  });

beforeEach(() => vi.resetAllMocks());

describe("POST /api/auth/register", () => {
  it("429 when the address has registered too often, before reading the body", async () => {
    rl.consume.mockRejectedValue(
      new ApiError(429, "RATE_LIMITED", "Too many attempts"),
    );
    const res = await register(
      json({ name: "Ann", email: "a@b.co", password: "password123" }),
    );
    expect(res.status).toBe(429);
    expect(registerUser).not.toHaveBeenCalled();
  });

  it("201 on success", async () => {
    registerUser.mockResolvedValue({ id: "u1", name: "Ann", email: "a@b.co" });
    const res = await register(
      json({ name: "Ann", email: "A@B.co", password: "password123" }),
    );
    expect(res.status).toBe(201);
    expect(registerUser).toHaveBeenCalledWith({
      name: "Ann",
      email: "a@b.co",
      password: "password123",
    });
  });

  it("400 with field errors for a short password", async () => {
    const res = await register(
      json({ name: "Ann", email: "a@b.co", password: "short" }),
    );
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error.code).toBe("VALIDATION_ERROR");
    expect(body.error.fields.password).toBeDefined();
    expect(registerUser).not.toHaveBeenCalled();
  });

  it("400 for malformed JSON", async () => {
    const res = await register(
      new Request("http://localhost/x", { method: "POST", body: "{" }),
    );
    expect(res.status).toBe(400);
  });

  it("409 when the email is taken", async () => {
    registerUser.mockRejectedValue(new ApiError(409, "EMAIL_TAKEN", "taken"));
    const res = await register(
      json({ name: "Ann", email: "a@b.co", password: "password123" }),
    );
    expect(res.status).toBe(409);
  });
});

describe("/api/me", () => {
  it("GET 401 when not logged in", async () => {
    requireUser.mockRejectedValue(
      new ApiError(401, "UNAUTHENTICATED", "Please log in"),
    );
    const res = await GET();
    expect(res.status).toBe(401);
    expect((await res.json()).error.code).toBe("UNAUTHENTICATED");
  });

  it("GET 403 for a disabled account", async () => {
    requireUser.mockRejectedValue(
      new ApiError(403, "ACCOUNT_DISABLED", "disabled"),
    );
    expect((await GET()).status).toBe(403);
  });

  it("GET returns the current user", async () => {
    requireUser.mockResolvedValue({ id: "u1", role: "student" });
    getMe.mockResolvedValue({ id: "u1" });
    const res = await GET();
    expect(getMe).toHaveBeenCalledWith("u1");
    expect(await res.json()).toEqual({ id: "u1" });
  });

  it("PATCH 400 for an empty body, 401 before validation when logged out", async () => {
    requireUser.mockResolvedValue({ id: "u1", role: "student" });
    expect((await PATCH(json({}))).status).toBe(400);
    requireUser.mockRejectedValue(new ApiError(401, "UNAUTHENTICATED", "x"));
    expect((await PATCH(json({ name: "Bo" }))).status).toBe(401);
  });

  it("PATCH updates the user", async () => {
    requireUser.mockResolvedValue({ id: "u1", role: "student" });
    updateMe.mockResolvedValue({ id: "u1", name: "Bo" });
    const res = await PATCH(json({ name: "Bo" }));
    expect(updateMe).toHaveBeenCalledWith("u1", { name: "Bo" });
    expect(res.status).toBe(200);
  });
});
