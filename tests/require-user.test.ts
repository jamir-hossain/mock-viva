import { beforeEach, describe, expect, it, vi } from "vitest";

const User = vi.hoisted(() => ({ findById: vi.fn() }));
const session = vi.hoisted(() => ({ current: null as unknown }));
vi.mock("@/models/user", () => ({ User }));
vi.mock("@/lib/db", () => ({ connectDb: vi.fn() }));
// requireUser calls auth(); stub NextAuth so no Auth.js runtime or secret is needed.
vi.mock("next-auth", () => ({
  default: () => ({
    handlers: {},
    signIn: vi.fn(),
    signOut: vi.fn(),
    auth: async () => session.current,
  }),
}));
vi.mock("next-auth/providers/credentials", () => ({ default: () => ({}) }));

import { requireAdmin, requireUser } from "@/lib/auth";

const dbUser = (over = {}) => ({
  select: async () => ({
    _id: { toString: () => "u1" },
    role: "student",
    isDisabled: false,
    ...over,
  }),
});

beforeEach(() => {
  vi.resetAllMocks();
  session.current = { user: { id: "u1" } };
});

describe("requireUser / requireAdmin", () => {
  it("401 without a session", async () => {
    session.current = null;
    await expect(requireUser()).rejects.toMatchObject({ status: 401 });
  });

  it("401 when the user no longer exists", async () => {
    User.findById.mockReturnValue({ select: async () => null });
    await expect(requireUser()).rejects.toMatchObject({ status: 401 });
  });

  it("403 ACCOUNT_DISABLED even with a valid token", async () => {
    User.findById.mockReturnValue(dbUser({ isDisabled: true }));
    await expect(requireUser()).rejects.toMatchObject({
      status: 403,
      code: "ACCOUNT_DISABLED",
    });
  });

  it("uses the database role, and blocks students from admin routes", async () => {
    User.findById.mockReturnValue(dbUser());
    await expect(requireUser()).resolves.toEqual({ id: "u1", role: "student" });
    await expect(requireAdmin()).rejects.toMatchObject({
      status: 403,
      code: "FORBIDDEN",
    });
    User.findById.mockReturnValue(dbUser({ role: "admin" }));
    await expect(requireAdmin()).resolves.toEqual({ id: "u1", role: "admin" });
  });
});
