import { AppShell } from '@/components/shell/app-shell';

// The owner's own dashboard: the same shell with the admin menu (a drawer on phones).
export default function AdminLayout({
   children,
}: {
   children: React.ReactNode;
}) {
   return <AppShell role="owner">{children}</AppShell>;
}
