'use client';

import { Button } from '@/components/ui/button';
import { PanelLeft } from 'lucide-react';
import { useEffect } from 'react';

// The sidebar mode is kept on <html data-sidebar="expanded|compact"> (set before first paint by the
// script in the root layout) and remembered in localStorage. CSS does the rest (the `compact:` variant).
function toggleSidebar() {
   const root = document.documentElement;
   const next = root.dataset.sidebar === 'compact' ? 'expanded' : 'compact';
   root.dataset.sidebar = next;
   try {
      localStorage.setItem('sidebar', next);
   } catch {
      // Private mode: the choice just is not remembered.
   }
}

export function SidebarTrigger() {
   // Keyboard shortcut "b", like the reference dashboard. Ignored while typing.
   useEffect(() => {
      function onKey(e: KeyboardEvent) {
         const el = e.target as HTMLElement | null;
         const typing = el?.closest(
            'input, textarea, select, [contenteditable]',
         );

         if (
            e.key === 'b' &&
            !e.ctrlKey &&
            !e.metaKey &&
            !e.altKey &&
            !typing
         ) {
            toggleSidebar();
         }
      }
      window.addEventListener('keydown', onKey);

      return () => window.removeEventListener('keydown', onKey);
   }, []);

   return (
      <Button
         size="icon"
         variant="ghost"
         className="size-10 rounded-full text-muted-foreground"
         aria-label="Collapse or expand the sidebar"
         title="Collapse or expand the sidebar (B)"
         onClick={toggleSidebar}
      >
         <PanelLeft className="size-4.5" />
      </Button>
   );
}
