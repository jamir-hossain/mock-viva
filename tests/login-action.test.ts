import { beforeEach, describe, expect, it, vi } from "vitest";

const signIn = vi.hoisted(() => vi.fn());
const redirect = vi.hoisted(() =>
  vi.fn((to: string) => {
    // Like Next.js, redirect() never returns: it throws.
    throw new Error(`NEXT_REDIRECT:${to}`);
  }),
);
const { FakeAuthError } = vi.hoisted(() => ({
  FakeAuthError: class FakeAuthError extends Error {},
}));
vi.mock("@/lib/auth", () => ({ signIn, signOut: vi.fn() }));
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
vi.mock("next/navigation", () => ({ redirect }));
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "x-forwarded-for": "1.2.3.4" }),
}));
vi.mock("next-auth", () => ({ AuthError: FakeAuthError }));
const getRoleByEmail = vi.hoisted(() => vi.fn());
vi.mock("@/services/users/get-role-by-email", () => ({ getRoleByEmail }));
const registerUser = vi.hoisted(() => vi.fn());
vi.mock("@/services/auth/register-user", () => ({ registerUser }));

import { loginAction, registerAction } from "@/app/actions/auth";
import { ApiError } from "@/lib/errors";

const form = (fields: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.set(k, v);

  return f;
};
const login = (extra: Record<string, string> = {}) =>
  loginAction({}, form({ email: "a@b.co", password: "password123", ...extra }));

beforeEach(() => {
  signIn.mockReset();
  redirect.mockClear();
  rl.consume.mockReset();
  rl.isLimited.mockReset();
  getRoleByEmail.mockReset();
  getRoleByEmail.mockResolvedValue("student");
});

describe("rate limits", () => {
  it("login shows a clear message and does not call Auth.js when the email is limited", async () => {
    rl.isLimited.mockResolvedValue(true);
    const out = await login();
    expect(out.error).toMatch(/too many/i);
    expect(out.values).toEqual({ email: "a@b.co" });
    expect(signIn).not.toHaveBeenCalled();
  });

  it("sign-up shows the message and creates nothing when the address is limited", async () => {
    rl.consume.mockRejectedValue(
      new ApiError(
        429,
        "RATE_LIMITED",
        "Too many attempts. Try again in 5 minutes.",
      ),
    );
    const out = await registerAction(
      {},
      form({ name: "Ann", email: "a@b.co", password: "password123" }),
    );
    expect(out.error).toMatch(/too many/i);
    expect(registerUser).not.toHaveBeenCalled();
    expect(rl.consume).toHaveBeenCalledWith(
      expect.objectContaining({ key: "register:1.2.3.4" }),
    );
  });
});

describe("loginAction", () => {
  it("asks Auth.js for the result instead of letting it redirect, and goes to the dashboard on success", async () => {
    signIn.mockResolvedValue("http://localhost:3000/dashboard");
    await expect(login()).rejects.toThrow("NEXT_REDIRECT:/dashboard");
    expect(signIn).toHaveBeenCalledWith("credentials", {
      email: "a@b.co",
      password: "password123",
      redirect: false,
    });
  });

  it("shows one message for a wrong password (Auth.js answers with an error URL)", async () => {
    signIn.mockResolvedValue(
      "http://localhost:3000/login?error=CredentialsSignin&code=credentials",
    );
    expect(await login()).toEqual({
      error: "Wrong email or password",
      values: { email: "a@b.co" },
    });
    expect(redirect).not.toHaveBeenCalled();
  });

  it("shows the same message if Auth.js throws an AuthError", async () => {
    signIn.mockRejectedValue(new FakeAuthError("x"));
    expect(await login()).toEqual({
      error: "Wrong email or password",
      values: { email: "a@b.co" },
    });
  });

  it("does not hide other errors", async () => {
    signIn.mockRejectedValue(new Error("database down"));
    await expect(login()).rejects.toThrow("database down");
  });

  it("rejects an empty or malformed form without calling Auth.js", async () => {
    expect(
      await loginAction({}, form({ email: "nope", password: "" })),
    ).toEqual({
      error: "Enter your email and password",
      values: { email: "nope" },
    });
    expect(signIn).not.toHaveBeenCalled();
  });

  it("returns to a same-site page after login, but never to another website", async () => {
    signIn.mockResolvedValue("http://localhost:3000/x");
    await expect(login({ callbackUrl: "/materials/new" })).rejects.toThrow(
      "NEXT_REDIRECT:/materials/new",
    );
    for (const evil of [
      "https://evil.example",
      "//evil.example",
      "javascript:alert(1)",
      "",
    ]) {
      await expect(login({ callbackUrl: evil })).rejects.toThrow(
        "NEXT_REDIRECT:/dashboard",
      );
    }
  });
});

describe("where each role lands after logging in", () => {
  const ok = () => signIn.mockResolvedValue("http://localhost:3000/x");

  it("students and examiners go to the dashboard, the owner to the admin dashboard", async () => {
    ok();
    for (const [role, to] of [
      ["student", "/dashboard"],
      ["examiner", "/dashboard"],
      ["owner", "/admin"],
    ] as const) {
      getRoleByEmail.mockResolvedValue(role);
      await expect(login()).rejects.toThrow(`NEXT_REDIRECT:${to}`);
    }
    expect(getRoleByEmail).toHaveBeenCalledWith("a@b.co");
  });

  it("returns to the page the person was going to when their role may open it", async () => {
    ok();
    getRoleByEmail.mockResolvedValue("owner");
    await expect(login({ callbackUrl: "/admin/users?q=ann" })).rejects.toThrow(
      "NEXT_REDIRECT:/admin/users?q=ann",
    );
  });

  it("ignores a page the role may not open, so nobody lands on a redirect", async () => {
    ok();
    getRoleByEmail.mockResolvedValue("owner");
    await expect(login({ callbackUrl: "/materials" })).rejects.toThrow(
      "NEXT_REDIRECT:/admin",
    );
    getRoleByEmail.mockResolvedValue("student");
    await expect(login({ callbackUrl: "/admin/users" })).rejects.toThrow(
      "NEXT_REDIRECT:/dashboard",
    );
  });
});

describe("form state keeps what was typed, but never the password", () => {
  it("login returns the email only", async () => {
    signIn.mockResolvedValue(
      "http://localhost:3000/login?error=CredentialsSignin",
    );
    const state = await login();
    expect(state.values).toEqual({ email: "a@b.co" });
    expect(JSON.stringify(state)).not.toContain("password123");
  });

  it("sign-up returns name and email with the field errors, not the password", async () => {
    const state = await registerAction(
      {},
      form({ name: "A", email: "bad", password: "short-pw1" }),
    );
    expect(state.fields).toMatchObject({
      name: expect.any(String),
      email: expect.any(String),
    });
    expect(state.values).toEqual({ name: "A", email: "bad" });
    expect(JSON.stringify(state)).not.toContain("short-pw1");
    expect(registerUser).not.toHaveBeenCalled();
  });

  it("sign-up keeps the typed values when the email is already registered", async () => {
    registerUser.mockRejectedValue(
      new ApiError(409, "EMAIL_TAKEN", "taken", {
        email: "Already registered",
      }),
    );
    const state = await registerAction(
      {},
      form({ name: "Ann", email: "a@b.co", password: "password123" }),
    );
    expect(state).toEqual({
      fields: { email: "Already registered" },
      values: { name: "Ann", email: "a@b.co" },
    });
  });
});
