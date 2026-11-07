import { Suspense } from "react";
import type { Metadata } from "next";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Log in · MockTalk" };

export default function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ callbackUrl?: string }>;
}) {
  return (
    <>
      <h1 className="mb-6 text-2xl font-semibold">Log in</h1>
      {/* searchParams is read at request time, so it sits behind a Suspense boundary. */}
      <Suspense fallback={<LoginForm callbackUrl="" />}>
        <Form searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Form({
  searchParams,
}: {
  searchParams: Promise<{ callbackUrl?: string }>;
}) {
  const { callbackUrl } = await searchParams;
  return <LoginForm callbackUrl={callbackUrl ?? ""} />;
}
