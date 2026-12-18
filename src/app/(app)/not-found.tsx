import { EmptyState } from '@/components/ui/feedback';
import { LinkButton } from '@/components/ui/link-button';

// Shown for notFound() calls and unknown ids, inside the app layout so the menu stays.
export default function AppNotFound() {
   return (
      <>
         <h1 className="sr-only">Page not found</h1>
         <EmptyState title="We could not find that page">
            <p>It may have been deleted, or the link is wrong.</p>
            <div className="mt-4">
               <LinkButton href="/dashboard" variant="outline">
                  Back to the dashboard
               </LinkButton>
            </div>
         </EmptyState>
      </>
   );
}
