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
        <section
          aria-labelledby="privacy-heading"
          className="mt-10 max-w-prose"
        >
          <h2 id="privacy-heading" className="text-sm font-medium">
            Your privacy
          </h2>
          <ul className="mt-2 ml-4 list-disc space-y-1 text-sm text-foreground/70">
            <li>
              Audio is recorded only if you tick the box before the call. It is
              stored privately and only you can play it.
            </li>
            <li>
              Your uploaded files are read for their text and then discarded.
              Your transcripts and reports are private to your account.
            </li>
            <li>
              You can delete a session, or your whole account with everything in
              it, at any time.
            </li>
          </ul>
        </section>
      </main>
    </>
  );
}
