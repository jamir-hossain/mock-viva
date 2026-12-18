'use client';

import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/feedback';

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
