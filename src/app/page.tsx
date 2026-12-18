import { SiteHeader } from '@/components/site-header';
import { LinkButton } from '@/components/ui/link-button';
import { ChartColumn, FileText, MessagesSquare } from 'lucide-react';

const FEATURES = [
   {
      icon: FileText,
      title: 'Your material',
      text: 'PDF, DOCX or plain text. Questions come from what you uploaded.',
   },
   {
      icon: MessagesSquare,
      title: 'A real conversation',
      text: '5, 10 or 20 minutes, in English or Bangla, viva or interview.',
   },
   {
      icon: ChartColumn,
      title: 'A scored report',
      text: 'Per-question score, what you covered, what you missed.',
   },
];

export default function Home() {
   return (
      <>
         <SiteHeader />
         <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-10 pb-12 md:px-14 md:pt-[72px]">
            <section className="grid items-center gap-10 md:grid-cols-[1.2fr_1fr] md:gap-14">
               <div>
                  <span className="inline-flex rounded-full bg-soft px-2.5 py-0.5 text-xs font-semibold text-soft-foreground">
                     English · বাংলা
                  </span>
                  <h1 className="my-4 text-[38px] leading-[1.08] font-bold tracking-tight md:text-[56px] md:leading-[1.05] md:tracking-[-0.03em]">
                     Practise your viva out loud, with an AI examiner.
                  </h1>
                  <p className="mb-7 max-w-[520px] text-base leading-relaxed text-muted-foreground md:text-lg">
                     Upload your notes or CV, start a timed voice call, and get
                     a scored report with the questions you missed.
                  </p>
                  <div className="flex flex-col gap-3 sm:flex-row">
                     <LinkButton
                        href="/register"
                        className="h-12 px-7 text-base md:h-[52px]"
                     >
                        Start practising
                     </LinkButton>
                     <LinkButton
                        href="/login"
                        variant="outline"
                        className="h-12 px-6 text-base md:h-[52px]"
                     >
                        Log in
                     </LinkButton>
                  </div>
               </div>

               <div
                  aria-hidden
                  className="flex flex-col gap-3.5 rounded-2xl border bg-card p-5 md:p-6"
               >
                  <div className="flex items-center gap-4">
                     <div className="flex size-24 flex-none flex-col items-center justify-center rounded-full border-[6px] border-primary">
                        <b className="text-3xl leading-none">81</b>
                        <span className="text-xs text-muted-foreground">
                           out of 100
                        </span>
                     </div>
                     <p className="text-sm leading-normal">
                        <b>Viva · Linear algebra</b>
                        <br />
                        <span className="text-muted-foreground">
                           Strong on norms. Revisit NumPy arrays.
                        </span>
                     </p>
                  </div>
                  <div className="flex gap-2.5">
                     {[
                        ['Pace', '148', 'wpm'],
                        ['Fillers', '2', 'found'],
                     ].map(([label, value, unit]) => (
                        <div
                           key={label}
                           className="flex-1 rounded-xl bg-muted p-3"
                        >
                           <div className="text-xs text-muted-foreground">
                              {label}
                           </div>
                           <b className="text-xl">{value}</b>
                           <div className="text-xs text-muted-foreground">
                              {unit}
                           </div>
                        </div>
                     ))}
                  </div>
               </div>
            </section>

            <section
               aria-label="What you get"
               className="mt-10 grid gap-4 md:mt-14 md:grid-cols-3"
            >
               {FEATURES.map(({ icon: Icon, title, text }) => (
                  <div key={title} className="rounded-2xl border bg-card p-5">
                     <span className="flex size-10 items-center justify-center rounded-xl bg-soft text-soft-foreground">
                        <Icon className="size-5" />
                     </span>
                     <h2 className="mt-3.5 mb-1.5 text-base font-bold">
                        {title}
                     </h2>
                     <p className="text-sm leading-normal text-muted-foreground">
                        {text}
                     </p>
                  </div>
               ))}
            </section>

            <section
               aria-labelledby="privacy-heading"
               className="mt-10 max-w-prose"
            >
               <h2 id="privacy-heading" className="text-sm font-semibold">
                  Your privacy
               </h2>
               <ul className="mt-2 ml-4 list-disc space-y-1 text-sm text-muted-foreground">
                  <li>
                     The conversation is recorded and saved only if you tick the
                     box before it starts. It is stored privately and only you
                     can play it.
                  </li>
                  <li>
                     Your uploaded files are read for their text and then
                     discarded. Your transcripts and reports are private to your
                     account.
                  </li>
                  <li>
                     You can delete a session, or your whole account with
                     everything in it, at any time.
                  </li>
               </ul>
            </section>
         </main>
      </>
   );
}
