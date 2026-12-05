import "server-only";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { createServiceClient } from "@/lib/supabase/service";

/**
 * Full database backup as one SQL file.
 *
 *  - "full": schema (every migration in supabase/migrations, in order) + login accounts + data.
 *            Run it once on a NEW, empty Supabase project.
 *  - "data": login accounts + data only, for a project that already has the schema.
 *
 * Data rows are inserted with jsonb_populate_recordset(...) so every column type round-trips
 * exactly, and with ON CONFLICT DO NOTHING so the file can be run again safely. Everything runs
 * in one transaction: if any statement fails, nothing is changed.
 * Not included: short-lived tables (customer_sessions, rate_limits). Uploaded Storage files are
 * added by the ZIP backup on the Backup page (see app/(admin)/backup/files/route.ts).
 */

/** Restore order follows the foreign keys (parents first). */
export const BACKUP_TABLES: { table: string; orderBy: string }[] = [
  { table: "agency_codes", orderBy: "code" },
  { table: "admin_users", orderBy: "user_id" },
  { table: "customers", orderBy: "id" },
  { table: "policies", orderBy: "id" },
  { table: "import_batches", orderBy: "id" },
  { table: "import_staging_records", orderBy: "id" },
  { table: "premium_due_entries", orderBy: "id" },
  { table: "commission_entries", orderBy: "id" },
  { table: "policy_update_history", orderBy: "id" },
  { table: "fup_update_requests", orderBy: "id" },
  { table: "premium_reminders", orderBy: "id" },
  { table: "survival_benefits", orderBy: "id" },
  { table: "policy_value_entries", orderBy: "id" },
  { table: "leads", orderBy: "id" },
  { table: "agent_settings", orderBy: "id" },
  { table: "message_templates", orderBy: "kind" },
  { table: "message_images", orderBy: "kind" },
  { table: "audit_logs", orderBy: "id" },
];

const CHUNK = 500;

function dollarQuote(text: string): string {
  let tag = "bk";
  while (text.includes(`$${tag}$`)) tag = `bk${Math.random().toString(36).slice(2, 8)}`;
  return `$${tag}$${text}$${tag}$`;
}

function insertRows(table: string, rows: Record<string, unknown>[], explicitColumns = false): string[] {
  const out: string[] = [];
  for (let i = 0; i < rows.length; i += CHUNK) {
    const chunk = rows.slice(i, i + CHUNK);
    const json = dollarQuote(JSON.stringify(chunk));
    if (explicitColumns) {
      // auth tables: list the columns we have (their generated columns were left out).
      const cols = [...new Set(chunk.flatMap((r) => Object.keys(r)))].map((c) => `"${c.replace(/"/g, '""')}"`).join(", ");
      out.push(`insert into ${table} (${cols})\n  select ${cols} from jsonb_populate_recordset(null::${table}, ${json}::jsonb)\n  on conflict do nothing;`);
    } else {
      out.push(`insert into ${table}\n  select * from jsonb_populate_recordset(null::${table}, ${json}::jsonb)\n  on conflict do nothing;`);
    }
  }
  return out;
}

async function readMigrations(): Promise<{ name: string; sql: string }[]> {
  const dir = path.join(process.cwd(), "supabase", "migrations");
  const files = (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort();
  return Promise.all(files.map(async (name) => ({ name, sql: await readFile(path.join(dir, name), "utf8") })));
}

export interface BackupResult {
  sql: string;
  counts: Record<string, number>;
}

export async function buildBackupSql(kind: "full" | "data"): Promise<BackupResult> {
  const svc = createServiceClient();
  const counts: Record<string, number> = {};
  const parts: string[] = [];
  const stamp = new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" });

  // Data first (so a failure aborts before we assemble anything).
  const data: string[] = [];
  const { data: auth, error: authErr } = await svc.rpc("backup_auth_export");
  if (authErr) throw new Error(`Login accounts could not be exported: ${authErr.message}`);
  const users = ((auth as { users?: Record<string, unknown>[] })?.users ?? []) as Record<string, unknown>[];
  const identities = ((auth as { identities?: Record<string, unknown>[] })?.identities ?? []) as Record<string, unknown>[];
  counts["auth.users (agent logins)"] = users.length;
  data.push("-- Agent login accounts (password hashes included, so the same passwords keep working)");
  data.push(...insertRows("auth.users", users, true), ...insertRows("auth.identities", identities, true));

  for (const { table, orderBy } of BACKUP_TABLES) {
    const rows: Record<string, unknown>[] = [];
    for (let from = 0; ; from += 1000) {
      const { data: page, error } = await svc.from(table).select("*").order(orderBy).range(from, from + 999);
      if (error) throw new Error(`${table}: ${error.message}`);
      rows.push(...((page ?? []) as Record<string, unknown>[]));
      if (!page || page.length < 1000) break;
    }
    counts[table] = rows.length;
    data.push(`\n-- ${table}: ${rows.length} rows`);
    if (table === "customers") {
      // family_head_id points inside the same table: insert everyone first, then link families.
      data.push(...insertRows("public.customers", rows.map((r) => ({ ...r, family_head_id: null }))));
      const links = rows.filter((r) => r.family_head_id).map((r) => ({ id: r.id, family_head_id: r.family_head_id }));
      if (links.length) {
        data.push(
          `update public.customers c set family_head_id = x.family_head_id\n  from jsonb_to_recordset(${dollarQuote(JSON.stringify(links))}::jsonb) as x(id uuid, family_head_id uuid)\n  where c.id = x.id;`,
        );
      }
    } else {
      data.push(...insertRows(`public.${table}`, rows));
    }
  }

  parts.push(
    "-- ─────────────────────────────────────────────────────────────────────────────",
    `-- Policy Desk database backup (${kind === "full" ? "schema + data" : "data only"})`,
    `-- Created: ${stamp} (IST)`,
    "--",
    "-- Restore:",
    kind === "full"
      ? "--   1. Create a NEW Supabase project (empty database)."
      : "--   1. Use a Supabase project that already has the Policy Desk schema (all migrations).",
    "--   2. Run this file: Supabase Dashboard -> SQL Editor (paste + Run), or",
    '--      psql "<new database connection string>" -f <this file>',
    "--   3. In .env.local set NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY and",
    "--      SUPABASE_SERVICE_ROLE_KEY to the new project's values, then restart the app.",
    "--",
    "-- Everything runs in one transaction: if any statement fails, nothing is changed.",
    "-- Rows: " + Object.entries(counts).map(([t, n]) => `${t}=${n}`).join(", "),
    "-- ─────────────────────────────────────────────────────────────────────────────",
    "",
    "begin;",
    "",
  );

  if (kind === "full") {
    for (const m of await readMigrations()) {
      parts.push(`-- ===== schema: ${m.name} =====`, m.sql.trim(), "");
    }
  }
  parts.push("-- ===== data =====", ...data, "", "commit;", "");
  return { sql: parts.join("\n"), counts };
}
