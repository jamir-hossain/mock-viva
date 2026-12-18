'use client';

import {
   Breadcrumb,
   BreadcrumbItem,
   BreadcrumbLink,
   BreadcrumbList,
   BreadcrumbPage,
   BreadcrumbSeparator,
} from '@/components/ui/breadcrumb';
import Link from 'next/link';
import { Fragment, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';

const subscribe = () => () => {};
// The header slot only exists in the browser (null while rendering on the server).
const getSlot = () => document.getElementById('header-breadcrumbs');
const getServerSlot = () => null;

/**
 * Where this page sits in the app (ported from know-desk). Every step links to its page except the
 * last, which is the current page. The shell layout is static and cannot receive props from a page,
 * so the page renders this component and the trail is placed in the shell header, next to the sidebar
 * button. The header is shown on every screen size, so phones get the trail too.
 */
export function Breadcrumbs({
   breadcrumbs,
}: {
   breadcrumbs: BreadcrumbEntry[];
}) {
   const slot = useSyncExternalStore(subscribe, getSlot, getServerSlot);

   if (breadcrumbs.length === 0) return null;

   return (
      <>
         {slot
            ? createPortal(
                 <div>
                    <Breadcrumb>
                       <BreadcrumbList className="flex-nowrap sm:gap-2">
                          {breadcrumbs.map((item, index) => {
                             const isLast = index === breadcrumbs.length - 1;

                             return (
                                <Fragment key={index}>
                                   <BreadcrumbItem className="min-w-0">
                                      {isLast || !item.href ? (
                                         <BreadcrumbPage className="max-w-md truncate">
                                            {item.title}
                                         </BreadcrumbPage>
                                      ) : (
                                         <BreadcrumbLink
                                            render={<Link href={item.href} />}
                                         >
                                            {item.title}
                                         </BreadcrumbLink>
                                      )}
                                   </BreadcrumbItem>
                                   {!isLast && <BreadcrumbSeparator />}
                                </Fragment>
                             );
                          })}
                       </BreadcrumbList>
                    </Breadcrumb>
                 </div>,
                 slot,
              )
            : null}
      </>
   );
}
