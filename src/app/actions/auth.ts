"use server";

import { AuthError } from "next-auth";
import { signIn, signOut } from "@/lib/auth";
import { ApiError, toFieldErrors } from "@/lib/errors";
import { loginSchema, registerSchema } from "@/lib/validation/auth";
import { registerUser } from "@/services/auth/register-user";

export type FormState = { error?: string; fields?: Record<string, string> };

// Only same-site paths: a login link must not be able to send people to another website.
function safeRedirect(value: FormDataEntryValue | null): string {
  const path = typeof value === "string" ? value : "";
  return path.startsWith("/") && !path.startsWith("//") ? path : "/dashboard";
}

export async function loginAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) return { error: "Enter your email and password" };

  try {
    await signIn("credentials", {
      ...parsed.data,
      redirectTo: safeRedirect(formData.get("callbackUrl")),
    });
  } catch (err) {
    // The same message for a wrong email and a wrong password, so emails cannot be probed.
    if (err instanceof AuthError) return { error: "Wrong email or password" };
    throw err; // a successful sign-in "throws" the redirect
  }
  return {};
}

export async function registerAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = registerSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) return { fields: toFieldErrors(parsed.error) };

  try {
    await registerUser(parsed.data);
  } catch (err) {
    if (err instanceof ApiError && err.code === "EMAIL_TAKEN")
      return { fields: err.fields };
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
