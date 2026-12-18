import { cn } from '@/lib/utils';
import type { Metadata } from 'next';
import { Geist, Geist_Mono, Inter, Noto_Sans_Bengali } from 'next/font/google';
import Script from 'next/script';
import './globals.css';

const inter = Inter({ subsets: ['latin'], variable: '--font-sans' });

// Bangla text (questions, captions, reports) needs its own glyphs.
const notoBengali = Noto_Sans_Bengali({
   subsets: ['bengali'],
   variable: '--font-bengali',
});

// Runs before first paint: applies the saved (or system) colour theme and the saved sidebar mode.
const INIT_UI = `try{var d=document.documentElement;var t=localStorage.getItem("theme");if(t==="dark"||(t!=="light"&&matchMedia("(prefers-color-scheme: dark)").matches))d.classList.add("dark");d.dataset.sidebar=localStorage.getItem("sidebar")==="compact"?"compact":"expanded"}catch(e){}`;

const geistSans = Geist({
   variable: '--font-geist-sans',
   subsets: ['latin'],
});

const geistMono = Geist_Mono({
   variable: '--font-geist-mono',
   subsets: ['latin'],
});

export const metadata: Metadata = {
   title: 'MockTalk',
   description:
      'Practice your viva or interview with a live AI examiner and get a scored report.',
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
   return (
      <html
         lang="en"
         suppressHydrationWarning
         className={cn(
            'h-full',
            'antialiased',
            geistSans.variable,
            geistMono.variable,
            'font-sans',
            inter.variable,
            notoBengali.variable,
         )}
      >
         <body className="flex min-h-full flex-col">
            <Script id="init-ui" strategy="beforeInteractive">
               {INIT_UI}
            </Script>
            {children}
         </body>
      </html>
   );
}
