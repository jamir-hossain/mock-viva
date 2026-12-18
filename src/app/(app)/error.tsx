'use client';

import { Alert } from '@/components/ui/feedback';
import { Button } from '@/components/ui/button';

export default function AppError({
   reset,
}: {
   error: Error;
   reset: () => void;
}) {
   return (
      <div className="space-y-4">
         <Alert>Something went wrong while loading this page.</Alert>
         <Button variant="secondary" onClick={reset}>
            Try again
         </Button>
      </div>
   );
}
