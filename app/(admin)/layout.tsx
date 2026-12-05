import { AppShell } from "@/components/layout/app-shell";
import { requireAdmin } from "@/lib/auth/admin";
import { OutboxSync } from "@/components/offline/outbox-sync";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const admin = await requireAdmin();
  return (
    <AppShell user={{ name: admin.fullName, email: admin.email }}>
      {children}
      <OutboxSync />
    </AppShell>
  );
}
