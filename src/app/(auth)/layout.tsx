import { Logo } from '@/components/logo';

// Phones: one column with the logo on top. Desktop: a soft brand panel on the left, the form on the right.
export default function AuthLayout({
   children,
}: {
   children: React.ReactNode;
}) {
   return (
      <div className="flex min-h-dvh flex-1">
         <aside className="hidden w-[46%] flex-col justify-between bg-soft p-14 text-soft-foreground lg:flex">
            <Logo />
            <div>
               <p className="text-[34px] leading-[1.15] font-bold tracking-tight">
                  “I stopped freezing in my viva after four practice calls.”
               </p>
               <p className="mt-3 text-sm opacity-85">
                  Final-year student, Dhaka
               </p>
            </div>
         </aside>
         <main className="flex flex-1 flex-col px-4 pt-4 pb-10 lg:items-center lg:justify-center lg:p-10">
            <Logo className="h-11 lg:hidden" />
            <div className="mt-4 w-full max-w-[380px] lg:mt-0">{children}</div>
         </main>
      </div>
   );
}
