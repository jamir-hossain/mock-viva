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
vi.mock("next/navigation", () => ({ redirect }));
vi.mock("next-auth", () => ({ AuthError: FakeAuthError }));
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
