import { AppShell } from '@/components/shell/app-shell';

// Signed-in student pages. The shell is static; each page checks the session behind its own Suspense.
export default function AppLayout({ children }: { children: React.ReactNode }) {
   return <AppShell role="student">{children}</AppShell>;
}
