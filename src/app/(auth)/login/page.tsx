import { Suspense } from "react";
import type { Metadata } from "next";
import { Alert } from "@/components/ui/feedback";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Log in · MockTalk" };

const NOTICES: Record<string, string> = {
  disabled: "This account has been disabled. Contact the administrator.",
  expired: "Your session ended. Please log in again.",
};

export default function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string }>;
}) {
  return (
    <>
      <h1 className="mb-6 text-2xl font-semibold">Log in</h1>
      {/* The query string is only known per request, so it is read behind a Suspense boundary. */}
      <Suspense fallback={null}>
        <Notice searchParams={searchParams} />
      </Suspense>
      <LoginForm />
    </>
  );
}

async function Notice({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string }>;
}) {
  const { notice } = await searchParams;
  const message = notice ? NOTICES[notice] : undefined;
  return message ? (
    <div className="mb-4">
      <Alert tone="info">{message}</Alert>
    </div>
  ) : null;
}
