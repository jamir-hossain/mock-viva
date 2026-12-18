import type { ReactNode } from 'react';

// The title block at the top of every page: heading, an optional line under it, and actions on the right.
export function PageHeader({
   title,
   description,
   actions,
}: {
   title: string;
   description?: ReactNode;
   actions?: ReactNode;
}) {
   return (
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3 md:mb-6 md:flex-nowrap">
         <div className="min-w-0 md:max-w-4xl">
            <h1 className="text-2xl font-bold tracking-tight md:text-[26px]">
               {title}
            </h1>
            {description ? (
               <p className="mt-1 text-sm text-muted-foreground">
                  {description}
               </p>
            ) : null}
         </div>

         {actions ? (
            <div className="flex items-center gap-2">{actions}</div>
         ) : null}
      </div>
   );
}

export function StatCard({
   label,
   value,
   hint,
}: {
   label: string;
   value: ReactNode;
   hint?: ReactNode;
}) {
   return (
      <div className="rounded-2xl border bg-card p-4">
         <p className="text-[13px] text-muted-foreground">{label}</p>
         <p className="mt-0.5 text-[28px] leading-tight font-bold tracking-tight">
            {value}
         </p>
         {hint ? (
            <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>
         ) : null}
      </div>
   );
}
