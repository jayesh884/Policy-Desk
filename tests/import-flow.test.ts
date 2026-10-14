/**
 * End-to-end test of the import pipeline against a real Postgres (PGlite):
 * parsers -> reconciliation engine -> staging rows -> apply_import_batch().
 * Supabase's auth/storage schemas are stubbed minimally.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { parseExcelMasterRows } from "../lib/importers/excel-master.ts";
import { parsePremiumDueListText } from "../lib/importers/premium-due-list.ts";
import { parseCommissionBillText } from "../lib/importers/commission-bill.ts";
import { reconcile, policyKey, type Snapshot } from "../lib/services/reconcile.ts";
import type { ParsedFile } from "../lib/importers/types.ts";

const ADMIN = "11111111-1111-1111-1111-111111111111";

const STUBS = `
create role anon; create role authenticated; create role service_role;
create schema auth;
create table auth.users (id uuid primary key, email text);
create function auth.uid() returns uuid language sql stable as
  $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create schema storage;
create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
alter table storage.objects enable row level security;
`;

function pagesFrom(file: string) {
  const text = readFileSync(new URL(`./fixtures/${file}`, import.meta.url), "utf8");
  return text.split("=====PAGE=====").map((chunk, i) => ({
    page: i + 1,
    lines: chunk.split(/\r?\n/).map((l) => l.trim()).filter(Boolean),
  }));
}

async function setup() {
  const db = new PGlite({ extensions: { pgcrypto, pg_trgm } });
  await db.exec(STUBS);
  const migration = readFileSync(new URL("../supabase/migrations/20261012000001_initial_schema.sql", import.meta.url), "utf8");
  await db.exec(migration);
  await db.exec(`
    grant usage on schema public to authenticated;
    grant all on all tables in schema public to authenticated;
    insert into auth.users values ('${ADMIN}', 'agent@example.com');
    insert into public.admin_users (user_id, full_name) values ('${ADMIN}', 'Agent');
  `);
  return db;
}

async function asAdmin<T>(db: PGlite, fn: () => Promise<T>): Promise<T> {
  await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${ADMIN}', false);`);
  try {
    return await fn();
  } finally {
    await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`);
  }
}

async function snapshotFrom(db: PGlite, file: ParsedFile<unknown>): Promise<Snapshot> {
  const snap: Snapshot = {
    policies: new Map(),
    policyNumberAgencies: new Map(),
    customers: new Map(),
    customersByNameDob: new Map(),
    commissionKeys: new Set(),
  };
  const toPlain = (row: Record<string, unknown>) => {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(row)) {
      out[k] = v instanceof Date ? v.toISOString().slice(0, 10) : typeof v === "string" && /^-?\d+\.\d+$/.test(v) ? Number(v) : v;
    }
    return out;
  };
  const policies = await db.query<Record<string, unknown>>(`select * from public.policies`);
  for (const raw of policies.rows) {
    const p = toPlain(raw) as never as Snapshot extends { policies: Map<string, infer P> } ? P : never;
    snap.policies.set(policyKey(p.agency_code, p.policy_number), p);
    snap.policyNumberAgencies.set(p.policy_number, [...(snap.policyNumberAgencies.get(p.policy_number) ?? []), p.agency_code]);
  }
  const customers = await db.query<Record<string, unknown>>(`select * from public.customers order by created_at`);
  for (const raw of customers.rows) {
    const c = toPlain(raw) as never as Snapshot extends { customers: Map<string, infer C> } ? C : never;
    snap.customers.set(c.id, c);
    if (c.date_of_birth) snap.customersByNameDob.set(`${c.name_key}|${c.date_of_birth}`, c);
  }
  const com = await db.query<{ k: string }>(
    `select agency_code||'|'||policy_number||'|'||due_date||'|'||reporting_period||'|'||batch_label k from public.commission_entries`,
  );
  for (const r of com.rows) snap.commissionKeys.add(r.k);
  void file;
  return snap;
}

async function stage(db: PGlite, file: ParsedFile<unknown>, name: string) {
  const { records } = reconcile(file, await snapshotFrom(db, file));
  return asAdmin(db, async () => {
    const batch = await db.query<{ id: string }>(
      `insert into public.import_batches (import_type, original_filename, file_sha256, agency_code, reporting_period, batch_label, uploaded_by)
       values ($1, $2, encode(digest($2 || random()::text, 'sha256'), 'hex'), $3, $4, $5, $6) returning id`,
      [file.importType, name, file.agencyCode, file.reportingPeriod, file.batchLabel, ADMIN],
    );
    const id = batch.rows[0].id;
    for (const r of records) {
      await db.query(
        `insert into public.import_staging_records (batch_id, row_number, agency_code, policy_number, source_values, normalized_values,
           matched_policy_id, matched_customer_id, classification, action, proposed_changes, validation_errors, conflict_details, notes, decision)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
        [id, r.row_number, r.agency_code, r.policy_number, JSON.stringify(r.source_values), JSON.stringify(r.normalized_values),
          r.matched_policy_id, r.matched_customer_id, r.classification, r.action, JSON.stringify(r.proposed_changes),
          JSON.stringify(r.validation_errors), JSON.stringify(r.conflict_details), JSON.stringify(r.notes), r.decision],
      );
    }
    return { id, records };
  });
}

const apply = (db: PGlite, id: string) =>
  asAdmin(db, () => db.query<{ r: Record<string, number> }>(`select public.apply_import_batch($1) r`, [id]));

const MASTER_HEADER = ["SN", "Policy No.", "Name", "F.U.P.", "Sum Ass.", "Plan/T/PT", "D.O.C.", "Mode", "Premium", "Mobile No.", "Agency Code", "Address", "DOB"];

test("full import flow with business rules", async () => {
  const db = await setup();

  // ---- 1. Excel master: two policies of one customer + policies later seen in the due list.
  const master = parseExcelMasterRows(
    [
      MASTER_HEADER,
      [1, "874885792", "Pareshbhai V", "28/09/2026", 100000, "814/20/20", "28/09/2014", "YLY", 5003, "9725023700", "0088487J", "Asha Society", "03/04/1990"],
      [2, "874885791", "Pareshbhai V", "28/09/2026", 100000, "814/19/19", "28/09/2014", "YLY", 5312, "9725023700", "0088487J", "Asha Society", "03/04/1990"],
      [3, "929891800", "Amrut Durgaji Meena", "15/12/2025", 300000, "921/25/25", "15/08/2021", "Mly", 1544, "", "LIC0247287J", "", "01/01/1980"],
      [4, "938116959", "Rajesh Jaganath Sharma", "15/07/2026", 1000000, "936/16/16", "15/06/2023", "Yly", 76011, "", "LIC0247287J", "", "05/05/1975"],
      [5, "928788022", "Shankarlal Dalchandji Suthar", "01/06/2026", 100000, "933/20/20", "01/01/2021", "Mly", 617, "", "0247287J", "", ""],
    ],
    "Sheet1",
  );
  const m = await stage(db, master, "master.xlsx");
  assert.deepEqual(m.records.map((r) => r.classification), ["NEW_POLICY", "NEW_POLICY", "NEW_POLICY", "NEW_POLICY", "NEW_POLICY"]);
  const mr = await apply(db, m.id);
  assert.equal(mr.rows[0].r.policies_created, 5);
  const custs = await db.query<{ n: number }>(`select count(*)::int n from public.customers`);
  assert.equal(custs.rows[0].n, 4, "Pareshbhai's two policies share one customer (name + DOB)");

  // ---- 2. Re-importing the same master is a no-op.
  const again = await stage(db, master, "master-again.xlsx");
  assert.ok(again.records.every((r) => r.classification === "UNCHANGED"), JSON.stringify(again.records.map((r) => [r.classification, r.proposed_changes])));

  // ---- 3. Premium due list.
  const due = parsePremiumDueListText(pagesFrom("premdue-202606.txt"));
  const d = await stage(db, due, "Premdue-202606.pdf");
  const byPolicy = new Map(d.records.map((r) => [r.policy_number, r]));
  assert.equal(byPolicy.get("929891800")!.classification, "FUP_CHANGED"); // 12/2025 -> 01/2026
  assert.equal(byPolicy.get("938116959")!.classification, "CONFLICT"); // 07/2026 stored, list says 06/2026
  assert.equal(byPolicy.get("928788022")!.classification, "UNCHANGED"); // 06/2026 both
  assert.equal(byPolicy.get("928788003")!.classification, "NEW_POLICY");
  assert.equal(byPolicy.get("928788003")!.decision, "PENDING");

  // Pending rows block the apply.
  await assert.rejects(apply(db, d.id), /awaiting review/);
  await asAdmin(db, () =>
    db.query(
      `update public.import_staging_records set decision = case when policy_number = '928788003' then 'APPROVED' else 'REJECTED' end
       where batch_id = $1 and decision = 'PENDING'`,
      [d.id],
    ),
  );
  const dr = await apply(db, d.id);
  assert.equal(dr.rows[0].r.policies_created, 1);

  const fups = await db.query<{ policy_number: string; fup: string; customer_id: string | null }>(
    `select policy_number, to_char(first_unpaid_premium, 'YYYY-MM') fup, customer_id from public.policies
     where policy_number in ('929891800', '938116959', '928788003') order by policy_number`,
  );
  assert.deepEqual(fups.rows.map((r) => [r.policy_number, r.fup]), [
    ["928788003", "2026-01"],
    ["929891800", "2026-01"],
    ["938116959", "2026-07"], // conflict rejected: untouched
  ]);
  assert.equal(fups.rows[0].customer_id, null, "due-list policies are created unlinked");

  const hist = await db.query<{ field_name: string; previous_value: string; new_value: string }>(
    `select h.field_name, h.previous_value, h.new_value from public.policy_update_history h
     join public.policies p on p.id = h.policy_id where p.policy_number = '929891800' and h.field_name like '%first_unpaid%'`,
  );
  assert.deepEqual(hist.rows, [{ field_name: "policy.first_unpaid_premium", previous_value: "2025-12-01", new_value: "2026-01-01" }]);
  const dueEntries = await db.query<{ n: number }>(`select count(*)::int n from public.premium_due_entries`);
  assert.equal(dueEntries.rows[0].n, 3, "929891800 + 928788022 (unchanged) + 928788003 (new)");

  // Applying twice is impossible.
  await assert.rejects(apply(db, d.id), /already applied/);

  // ---- 4. Optimistic concurrency: a manual edit between staging and apply blocks the apply.
  const due2 = parsePremiumDueListText(pagesFrom("premdue-202606.txt"));
  const d2 = await stage(db, due2, "Premdue-202606-copy.pdf");
  assert.equal(new Map(d2.records.map((r) => [r.policy_number, r])).get("929891800")!.classification, "UNCHANGED");
  await asAdmin(db, () =>
    db.query(`update public.import_staging_records set decision = 'REJECTED' where batch_id = $1 and decision = 'PENDING'`, [d2.id]),
  );
  await db.query(`update public.policies set first_unpaid_premium = '2025-01-01' where policy_number = '928788022'`);
  const d3 = await stage(db, due2, "Premdue-202606-copy2.pdf");
  await asAdmin(db, () =>
    db.query(`update public.import_staging_records set decision = 'REJECTED' where batch_id = $1 and decision = 'PENDING'`, [d3.id]),
  );
  await db.query(`update public.policies set first_unpaid_premium = '2025-02-01' where policy_number = '928788022'`);
  await assert.rejects(apply(db, d3.id), /changed after this import was staged/);

  // ---- 5. Commission bill: recorded once, never changes F.U.P.; re-upload is all duplicates.
  const cm = parseCommissionBillText(pagesFrom("cm-202605-2.txt"));
  const c = await stage(db, cm, "CM-87J-20260502.pdf");
  assert.ok(c.records.every((r) => r.decision === "APPROVED"));
  const cr = await apply(db, c.id);
  assert.equal(cr.rows[0].r.commission_recorded, 19);
  const c2 = await stage(db, cm, "CM-87J-20260502-again.pdf");
  assert.ok(c2.records.every((r) => r.classification === "DUPLICATE"));
  const fupAfter = await db.query<{ fup: string }>(
    `select to_char(first_unpaid_premium, 'YYYY-MM') fup from public.policies where policy_number = '929891800'`,
  );
  assert.equal(fupAfter.rows[0].fup, "2026-01");

  // ---- 6. RLS: a signed-in non-admin sees nothing and cannot apply.
  await db.exec(`insert into auth.users values ('22222222-2222-2222-2222-222222222222', 'x@example.com')`);
  await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);`);
  const visible = await db.query<{ n: number }>(`select count(*)::int n from public.policies`);
  assert.equal(visible.rows[0].n, 0);
  await assert.rejects(db.query(`select public.apply_import_batch($1)`, [c.id]), /Not authorized/);
  await db.exec(`reset role;`);

  // ---- 7. Dashboard stats function runs.
  const stats = await asAdmin(db, () => db.query<{ s: Record<string, unknown> }>(`select public.dashboard_stats() s`));
  assert.equal(stats.rows[0].s.total_policies, 6);
});
