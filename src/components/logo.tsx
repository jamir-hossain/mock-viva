import Link from 'next/link';

// The MockTalk mark and name. `showName={false}` shows only the mark (the phone header).
export function Logo({
   className = '',
   href = '/',
   showName = true,
}: {
   className?: string;
   href?: string;
   showName?: boolean;
}) {
   return (
      <Link
         href={href}
         aria-label={showName ? undefined : 'MockTalk'}
         className={`flex items-center gap-2.5 ${className}`}
      >
         <span
            aria-hidden
            className="flex size-8 items-center justify-center rounded-[9px] bg-primary text-[15px] font-extrabold text-primary-foreground"
         >
            M
         </span>
         {showName ? <span className="text-lg font-bold">MockTalk</span> : null}
      </Link>
   );
}
