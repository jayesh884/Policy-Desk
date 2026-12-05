import { DatabaseBackup, Download, KeyRound, Server, ShieldCheck, TriangleAlert } from "lucide-react";
import { requireAdmin } from "@/lib/auth/admin";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/primitives";
import { PageHeader } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { BACKUP_TABLES } from "@/lib/services/backup";
import { formatNumber } from "@/lib/utils/format";
import { ZipBackupButton } from "@/components/backup/zip-backup-button";

export const metadata = { title: "Backup" };

const LABEL: Record<string, string> = {
  agency_codes: "Agency codes",
  admin_users: "Agent accounts",
  customers: "Customers",
  policies: "Policies",
  import_batches: "Import batches",
  import_staging_records: "Import records",
  premium_due_entries: "Due-list entries",
  commission_entries: "Commission entries",
  policy_update_history: "Update history",
  fup_update_requests: "Customer updates",
  premium_reminders: "Reminders sent",
  survival_benefits: "Survival benefits",
  policy_value_entries: "Maturity / bonus / surrender / loan values",
  leads: "Leads (proposal details)",
  agent_settings: "Agent details for PDFs",
  message_templates: "WhatsApp templates",
  message_images: "Reminder images (settings)",
  audit_logs: "Audit logs (15 days)",
};

export default async function BackupPage() {
  const { supabase } = await requireAdmin();
  const counts = await Promise.all(
    BACKUP_TABLES.map(async ({ table }) => {
      const { count } = await supabase.from(table).select("*", { count: "exact", head: true });
      return { table, count: count ?? 0 };
    }),
  );
  const total = counts.reduce((a, c) => a + c.count, 0);

  return (
    <>
      <PageHeader
        title="Backup"
        description="Download everything saved in the database as one SQL file. Restore it on a new database and only the connection settings change."
      />

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <DatabaseBackup className="h-5 w-5 text-indigo-600" /> Download backup
            </CardTitle>
            <CardDescription>{formatNumber(total)} rows across {counts.length} tables, plus agent login accounts.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-2xl border border-indigo-100 bg-indigo-50/50 p-4">
                <p className="font-semibold text-slate-900">Full backup (recommended)</p>
                <p className="mt-1 text-sm text-slate-600">
                  One ZIP: schema + data (SQL), an Excel copy of every table, and every uploaded file (lead documents and photos, WhatsApp images, import files).
                </p>
                <ZipBackupButton />
                <a href="/backup/download?type=full" download className="mt-2 block text-center text-xs font-medium text-indigo-700 underline-offset-2 hover:underline">
                  Database only (.sql, no files)
                </a>
                <a href="/backup/excel" download className="mt-1 block text-center text-xs font-medium text-indigo-700 underline-offset-2 hover:underline">
                  All data in Excel (one sheet per table)
                </a>
              </div>
              <div className="rounded-2xl border p-4">
                <p className="font-semibold text-slate-900">Data only</p>
                <p className="mt-1 text-sm text-slate-600">Just the rows. For a project where the schema (migrations) is already set up.</p>
                <Button variant="outline" className="mt-3 w-full" asChild>
                  <a href="/backup/download?type=data" download>
                    <Download /> Download data only
                  </a>
                </Button>
              </div>
            </div>
            <p className="flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2.5 text-sm text-amber-900 ring-1 ring-amber-200">
              <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
              The file contains all customer data and the agents&apos; password hashes. Keep it private (e.g. an encrypted drive) and never share it.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>What&apos;s inside</CardTitle>
          </CardHeader>
          <CardContent className="px-0 md:px-0">
            <ul className="divide-y border-t text-sm">
              {counts.map((c) => (
                <li key={c.table} className="flex items-center justify-between px-4 py-2 md:px-5">
                  <span className="text-slate-600">{LABEL[c.table] ?? c.table}</span>
                  <span className="tabular font-semibold text-slate-900">{formatNumber(c.count)}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>

      <Card className="mt-4">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Server className="h-5 w-5 text-indigo-600" /> Restore on a new database
          </CardTitle>
        </CardHeader>
        <CardContent>
          <ol className="space-y-3 text-sm text-slate-700">
            <li className="flex gap-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-xs font-semibold text-white">1</span>
              <span>Create a new project on supabase.com (it starts with an empty database).</span>
            </li>
            <li className="flex gap-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-xs font-semibold text-white">2</span>
              <span>
                Run the <strong>full backup</strong> file: Supabase Dashboard → SQL Editor → paste → Run. For a large file use psql:{" "}
                <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">psql &quot;&lt;connection string&gt;&quot; -f policy-desk-backup-full-&lt;date&gt;.sql</code>. It runs as one
                transaction — if anything fails, nothing is changed.
              </span>
            </li>
            <li className="flex gap-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-xs font-semibold text-white">3</span>
              <span>
                Uploaded files: in Supabase Dashboard → Storage open each bucket (<strong>imports</strong>, <strong>lead-files</strong>,{" "}
                <strong>message-images</strong>) and upload the contents of the matching <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">storage/&lt;bucket&gt;/</code>{" "}
                folder from the ZIP, keeping the same folder names.
              </span>
            </li>
            <li className="flex gap-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-xs font-semibold text-white">4</span>
              <span>
                In <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">.env.local</code> (and on your hosting) replace{" "}
                <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">NEXT_PUBLIC_SUPABASE_URL</code>,{" "}
                <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY</code> and{" "}
                <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">SUPABASE_SERVICE_ROLE_KEY</code> with the new project&apos;s values (Project Settings → API), then
                restart the app. Your agent logins and passwords keep working.
              </span>
            </li>
          </ol>
          <div className="mt-4 grid gap-2 text-xs text-slate-500 sm:grid-cols-2">
            <p className="flex items-start gap-2">
              <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" /> Safe to run again: existing rows are skipped, nothing is duplicated.
            </p>
            <p className="flex items-start gap-2">
              <KeyRound className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-500" /> Not included: uploaded original PDF/Excel files and temporary sign-in sessions.
            </p>
          </div>
        </CardContent>
      </Card>
    </>
  );
}
