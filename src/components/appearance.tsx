'use client';

import { Button } from '@/components/ui/button';
import { cn } from 'cn';
import { Moon, Sun } from 'lucide-react';

// The colour theme is the `dark` class on <html>. A script in the root layout sets it before first
// paint from localStorage ("theme") or the system setting; this button only switches it.
type ResolvedAppearance = 'light' | 'dark';

function resolvedAppearance(): ResolvedAppearance {
   return document.documentElement.classList.contains('dark')
      ? 'dark'
      : 'light';
}

function updateAppearance(mode: ResolvedAppearance) {
   const root = document.documentElement;
   root.classList.toggle('dark', mode === 'dark');
   root.style.colorScheme = mode;
   try {
      localStorage.setItem('theme', mode);
   } catch {
      // Private mode: the choice just is not remembered.
   }
}

/**
 * Light/dark switch. Both icons are rendered and CSS shows the right one (`dark:`), so there is no
 * flash and no hydration mismatch even though the server does not know the theme.
 */
export function Appearance({ className }: { className?: string }) {
   return (
      <Button
         size="icon"
         variant="ghost"
         className={cn('size-10 rounded-full', className)}
         onClick={() =>
            updateAppearance(resolvedAppearance() === 'dark' ? 'light' : 'dark')
         }
      >
         <Sun className="hidden size-5 dark:block" />
         <Moon className="size-5 dark:hidden" />
         <span className="sr-only">Toggle theme</span>
      </Button>
   );
}
