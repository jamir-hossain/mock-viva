import { beforeEach, describe, expect, it, vi } from "vitest";

const requireUser = vi.hoisted(() => vi.fn());
const redirect = vi.hoisted(() =>
  vi.fn((to: string) => {
    // Like Next.js, redirect() never returns: it throws.
    throw new Error(`NEXT_REDIRECT:${to}`);
  }),
);
vi.mock("@/lib/auth", () => ({ requireUser }));
vi.mock("next/navigation", () => ({ redirect }));

import { ApiError } from "@/lib/errors";
import { getPageAdmin, getPageUser } from "@/lib/page-auth";

beforeEach(() => vi.clearAllMocks());

describe("getPageUser", () => {
  it("returns the user", async () => {
    requireUser.mockResolvedValue({ id: "u1", role: "student" });
    expect(await getPageUser()).toEqual({ id: "u1", role: "student" });
  });

  it("sends an invalid session through /logout, not straight to /login, so the proxy cannot bounce it back", async () => {
    requireUser.mockRejectedValue(new ApiError(401, "UNAUTHENTICATED", "x"));
    await expect(getPageUser()).rejects.toThrow("NEXT_REDIRECT:/logout");
    requireUser.mockRejectedValue(new ApiError(403, "ACCOUNT_DISABLED", "x"));
    await expect(getPageUser()).rejects.toThrow(
      "NEXT_REDIRECT:/logout?reason=disabled",
    );
  });

  it("does not hide other errors", async () => {
    requireUser.mockRejectedValue(new Error("database down"));
    await expect(getPageUser()).rejects.toThrow("database down");
  });
});

describe("getPageAdmin", () => {
  it("returns an admin", async () => {
    requireUser.mockResolvedValue({ id: "a1", role: "owner" });
    expect(await getPageAdmin()).toEqual({ id: "a1", role: "owner" });
  });

  it("sends a student to the dashboard", async () => {
    requireUser.mockResolvedValue({ id: "u1", role: "student" });
    await expect(getPageAdmin()).rejects.toThrow("NEXT_REDIRECT:/dashboard");
  });

  it("sends an examiner to the dashboard too", async () => {
    requireUser.mockResolvedValue({ id: "x1", role: "examiner" });
    await expect(getPageAdmin()).rejects.toThrow("NEXT_REDIRECT:/dashboard");
  });

  it("sends an invalid session through /logout", async () => {
    requireUser.mockRejectedValue(new ApiError(401, "UNAUTHENTICATED", "x"));
    await expect(getPageAdmin()).rejects.toThrow("NEXT_REDIRECT:/logout");
  });
});
