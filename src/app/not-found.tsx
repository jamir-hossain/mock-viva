import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/feedback";

export default function NotFound() {
  return (
    <main className="mx-auto w-full max-w-xl flex-1 px-4 py-16">
      <h1 className="sr-only">Page not found</h1>
      <EmptyState title="Page not found">
        <p>The address may be wrong or the page may have moved.</p>
        <div className="mt-4">
          <ButtonLink href="/" variant="secondary">
            Go to the home page
          </ButtonLink>
        </div>
      </EmptyState>
    </main>
  );
}
