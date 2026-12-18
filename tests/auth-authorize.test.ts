import { beforeEach, describe, expect, it, vi } from "vitest";

const captured = vi.hoisted(() => ({
  authorize: undefined as undefined | ((raw: unknown) => Promise<unknown>),
}));
const verifyCredentials = vi.hoisted(() => vi.fn());

vi.mock("next-auth", () => ({
  default: () => ({
    handlers: {},
    signIn: vi.fn(),
    signOut: vi.fn(),
    auth: vi.fn(),
  }),
}));
vi.mock("next-auth/providers/credentials", () => ({
  default: (config: { authorize: (raw: unknown) => Promise<unknown> }) => {
    captured.authorize = config.authorize;

    return {};
  },
}));
vi.mock("@/models/user", () => ({ User: {} }));
vi.mock("@/lib/db", () => ({ connectDb: vi.fn() }));
vi.mock("@/services/auth/verify-credentials", () => ({ verifyCredentials }));

await import("@/lib/auth");

describe("login (Credentials authorize)", () => {
  beforeEach(() => verifyCredentials.mockReset());

  it("returns the user for correct credentials, with the email lowercased", async () => {
    verifyCredentials.mockResolvedValue({ id: "u1", role: "student" });
    expect(
      await captured.authorize!({ email: "A@b.co", password: "password123" }),
    ).toEqual({
      id: "u1",
      role: "student",
    });
    expect(verifyCredentials).toHaveBeenCalledWith({
      email: "a@b.co",
      password: "password123",
    });
  });

  it("returns null for wrong credentials", async () => {
    verifyCredentials.mockResolvedValue(null);
    expect(
      await captured.authorize!({
        email: "a@b.co",
        password: "wrong-password",
      }),
    ).toBeNull();
  });

  it("returns null for malformed input, without touching the database", async () => {
    expect(
      await captured.authorize!({ email: "nope", password: "" }),
    ).toBeNull();
    expect(await captured.authorize!(undefined)).toBeNull();
    expect(verifyCredentials).not.toHaveBeenCalled();
  });
});
