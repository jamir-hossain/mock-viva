import { SiteHeader } from "@/components/site-header";
import { ButtonLink } from "@/components/ui/button";

export default function Home() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-16">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
          Practice your viva or interview out loud
        </h1>
        <p className="mt-4 max-w-prose text-foreground/70">
          Upload your notes, CV or a job description, then talk to an AI
          examiner in English or Bangla. When the call ends, you get a scored
          report with what you covered and what you missed.
        </p>
        <div className="mt-8 flex gap-3">
          <ButtonLink href="/register">Get started</ButtonLink>
          <ButtonLink href="/login" variant="secondary">
            Log in
          </ButtonLink>
        </div>
        <p className="mt-10 max-w-prose text-sm text-foreground/60">
          Privacy: audio is recorded only if you choose to save it, and it is
          never shared. You can delete a session or your account at any time.
        </p>
      </main>
    </>
  );
}
