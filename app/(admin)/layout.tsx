import { AppShell } from "@/components/layout/app-shell";
import { requireAdmin } from "@/lib/auth/admin";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const admin = await requireAdmin();
  return <AppShell user={{ name: admin.fullName, email: admin.email }}>{children}</AppShell>;
}
