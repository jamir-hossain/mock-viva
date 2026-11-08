"use server";

import { AuthError } from "next-auth";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { signIn, signOut } from "@/lib/auth";
import { ApiError, toFieldErrors } from "@/lib/errors";
import { loginSchema, registerSchema } from "@/lib/validation/auth";
import {
  clientIp,
  consumeRateLimit,
  isRateLimited,
  loginLimit,
  registerLimit,
} from "@/services/rate-limit/rate-limit";
import { registerUser } from "@/services/auth/register-user";

// `values` hands the typed (non-secret) fields back, because React clears an uncontrolled form after
// every action and a typo in the password should not wipe the email. Passwords are never sent back.
export type FormState = {
  error?: string;
  fields?: Record<string, string>;
  values?: { name?: string; email?: string };
};

// Only same-site paths: a login link must not be able to send people to another website.
function safeRedirect(value: FormDataEntryValue | null): string {
  const path = typeof value === "string" ? value : "";
  return path.startsWith("/") && !path.startsWith("//") ? path : "/dashboard";
}

export async function loginAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const values = { email: String(formData.get("email") ?? "") };
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success)
    return { error: "Enter your email and password", values };

  // Read-only here: the attempt itself is counted inside Auth.js, which is also reachable directly.
  if (await isRateLimited(loginLimit(parsed.data.email)))
    return {
      error: "Too many sign-in attempts. Try again in a few minutes.",
      values,
    };

  let url: string;
  try {
    // redirect: false makes signIn return the URL it would go to. Without it, a wrong password also
    // redirects (to /login?error=...), so the form could never show a message: found by the browser test.
    url = await signIn("credentials", { ...parsed.data, redirect: false });
  } catch (err) {
    if (err instanceof AuthError)
      return { error: "Wrong email or password", values };
    throw err;
  }
  // The same message for a wrong email and a wrong password, so emails cannot be probed.
  if (new URL(url, "http://localhost").searchParams.has("error"))
    return { error: "Wrong email or password", values };

  redirect(safeRedirect(formData.get("callbackUrl")));
}

export async function registerAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const values = {
    name: String(formData.get("name") ?? ""),
    email: String(formData.get("email") ?? ""),
  };
  const parsed = registerSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) return { fields: toFieldErrors(parsed.error), values };

  try {
    await consumeRateLimit(registerLimit(clientIp(await headers())));
    await registerUser(parsed.data);
  } catch (err) {
    if (err instanceof ApiError && err.code === "EMAIL_TAKEN")
      return { fields: err.fields, values };
    if (err instanceof ApiError && err.code === "RATE_LIMITED")
      return { error: err.message, values };
    throw err;
  }
  await signIn("credentials", {
    email: parsed.data.email,
    password: parsed.data.password,
    redirectTo: "/dashboard",
  });
  return {};
}

export async function logoutAction() {
  await signOut({ redirectTo: "/login" });
}
