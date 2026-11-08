import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/feedback";

// Shown for notFound() calls and unknown ids, inside the app layout so the menu stays.
export default function AppNotFound() {
  return (
    <>
      <h1 className="sr-only">Page not found</h1>
      <EmptyState title="We could not find that page">
        <p>It may have been deleted, or the link is wrong.</p>
        <div className="mt-4">
          <ButtonLink href="/dashboard" variant="secondary">
            Back to the dashboard
          </ButtonLink>
        </div>
      </EmptyState>
    </>
  );
}
