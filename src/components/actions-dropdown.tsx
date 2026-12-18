'use client';

import { DeleteModal } from '@/components/delete-modal';
import {
   DropdownMenu,
   DropdownMenuContent,
   DropdownMenuGroup,
   DropdownMenuItem,
   DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { apiFetch } from '@/lib/api-client';
import { cn } from '@/lib/utils';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type ReactElement, type ReactNode } from 'react';

export type ActionRoute = {
   label: string;
   /** get: a page link. put/delete: an API route called with that method. action: run onClick. */
   method: 'get' | 'put' | 'delete' | 'action';
   route?: string;
   onClick?: () => void;
   /** Confirmation text for delete. */
   message?: string;
   /** false hides the item (e.g. a permission check). */
   role?: boolean;
   /** Shown before the label. Required: every action has an icon. */
   icon: ReactNode;
};

type Props = {
   routes: ActionRoute[];
   /**
    * The element that opens the menu: a Button, an icon button or any other component. It becomes the
    * menu's trigger itself (no extra button around it), so give it an accessible name.
    */
   trigger: ReactElement;
   side?: 'left' | 'right' | 'top' | 'bottom';
   align?: 'center' | 'start' | 'end';
   className?: string;
};

/** One menu for a row, card or section with three or more actions. */
export function ActionsDropdown({
   routes,
   trigger,
   side = 'left',
   align = 'center',
   className,
}: Props) {
   const router = useRouter();
   const [deleting, setDeleting] = useState<ActionRoute | null>(null);

   async function callApi(route: ActionRoute) {
      await apiFetch(route.route!, { method: route.method.toUpperCase() });
      router.refresh();
   }

   return (
      <>
         <DropdownMenu>
            <DropdownMenuTrigger render={trigger} />
            <DropdownMenuContent
               side={side}
               align={align}
               className={cn('min-w-36', className)}
            >
               <DropdownMenuGroup>
                  {routes.map((route, index) => {
                     if (route.role === false) return null;

                     if (route.method === 'get') {
                        return (
                           <DropdownMenuItem
                              key={index}
                              render={<Link href={route.route!} />}
                           >
                              {route.icon}
                              {route.label}
                           </DropdownMenuItem>
                        );
                     }

                     if (route.method === 'delete') {
                        return (
                           <DropdownMenuItem
                              key={index}
                              variant="destructive"
                              onClick={() => setDeleting(route)}
                           >
                              {route.icon}
                              {route.label}
                           </DropdownMenuItem>
                        );
                     }

                     return (
                        <DropdownMenuItem
                           key={index}
                           onClick={() =>
                              route.method === 'put'
                                 ? void callApi(route)
                                 : route.onClick?.()
                           }
                        >
                           {route.icon}
                           {route.label}
                        </DropdownMenuItem>
                     );
                  })}
               </DropdownMenuGroup>
            </DropdownMenuContent>
         </DropdownMenu>

         {deleting && (
            <DeleteModal
               open
               onOpenChange={(open) => !open && setDeleting(null)}
               routePath={deleting.route!}
               message={deleting.message}
            />
         )}
      </>
   );
}
