# Policy Desk — LIC Agent Customer & Policy Management Portal

A Next.js 15 + Supabase application for an LIC agent to maintain customers and policies, import the Excel Master Report,
monthly Premium Due List PDFs and Agency Commission bills, review every change before it is applied, and give customers a
secure read-only portal.

> This is an independent agent's tool. It is not an official LIC of India service and does not calculate maturity, bonus or
> surrender values.

---

## 1. Features

| Area | What it does |
|---|---|
| Dashboard | Customers, policies, dues this month / overdue, F.U.P. updates, imports awaiting approval, annualised premium, charts (F.U.P. by month, payment modes, commission trend). Date-range filter for every card and list; **Export Excel** writes the whole dashboard (cards, status tiles, charts as tables, complete lists) for the chosen period |
| Customers | Search (name / mobile / policy no.), server-side pagination, create / edit, merge duplicate profiles, all policies per customer |
| Policy Master | Filters (status, mode, F.U.P., agency code, unlinked, date range on next due / D.O.C. / maturity), rows coloured by status (in force green, lapsed yellow, marked red), detail page with update history, due-list history and commission entries, manual correction with mandatory reason, link to customer. Mark a policy **Surrendered / FP cheque dishonour / Death claim / Closed** (one or many at once) |
| Imports | Excel Master, Premium Due List PDF, Commission Bill PDF → staging → review (old vs new, conflicts) → atomic apply. CSV report, original file kept |
| Upcoming Dues | Policies by F.U.P. with due date (F.U.P. month + D.O.C. day), arrears from latest due list |
| History & audit | Field-level policy history (old → new, source import, user, reason) and audit log of admin + portal events |
| Customer portal | Policy number + date of birth → session limited to that customer's policies (only customers enabled in Portal Access; rate-limited) |
| Portfolio site | Public home page `/` with services, experience, contact and Customer / Agent login (edit `lib/agent-profile.ts`) |
| WhatsApp messages | One page (sidebar → WhatsApp Messages) to edit every reminder text — premium due, overdue, follow-up line, birthday, survival benefit, maturity — in English, Hindi and Gujarati, with {placeholders}, live preview and reset to default. One image per type (premium, birthday, SB, maturity), optionally with the customer's name and details written on it. Reminders, Birthdays and Benefits have a message-language switch. The button always opens the customer's own chat with the text; computer: the image is copied, press Ctrl+V in the chat; phone: "Save image" to attach from the gallery. "Edit before sending" opens an editor (language, text, image on/off) for each message |
| Benefits & maturity | Survival benefits and maturities by period, WhatsApp message, Excel export (current view, all dates, or only ticked rows) |
| Exports | Every PDF asks for its language first (English / हिन्दी / ગુજરાતી; Hindi & Gujarati shaped with fontkit + Noto fonts in `lib/assets/fonts`, OFL). Customer PDF statement, family PDF (all members' policies in one file), copy/WhatsApp share, Policy Master Excel (every policy + customer field) & PDF (light theme) with current filters or only ticked rows, Benefits Excel, Dashboard Excel |
| Mobile | Fixed bottom navigation (Home, Customers, Policies, Imports, More), safe-area padding, card layouts for tables, bottom-sheet dialogs |

## 2. Tech stack

Next.js 15 (App Router, Server Components, Server Actions, Route Handlers) · TypeScript (strict) · Supabase Postgres + Auth +
Storage · Tailwind CSS 3 · shadcn/ui-style components on Radix · Lucide · React Hook Form + Zod · TanStack Table · Recharts ·
SheetJS (Excel/CSV) · unpdf/pdf.js (PDF text with positions) · jsPDF + autotable (PDF exports).

**Node.js 22 or newer is required** (Supabase JS and unpdf require it; Vercel uses Node 22 by default). `.node-version` pins 22.

## 3. Project structure

```
app/
  (admin)/            dashboard, customers, policies, imports, dues, fup-history, audit-logs, portal-access, settings, more
  login/              agent sign-in (Supabase Auth, email + password)
  portal/             customer portal (policy no. + DOB → policies)
components/           ui/ (design system), layout/ (sidebar + bottom nav), customers/, policies/, imports/, dashboard/
lib/
  importers/          excel-master.ts, premium-due-list.ts, commission-bill.ts, pdf-text.ts, file-validation.ts
  services/           reconcile.ts (classification engine), imports.ts (staging), audit, rate-limit, mailer
  auth/               admin guard, customer sessions
  supabase/           server (RLS, user session) and service-role clients
  validations/        Zod schemas
  utils/              normalization, formatting
supabase/migrations/  schema, RLS policies, apply_import_batch(), dashboard_stats(), storage bucket
tests/                parser tests + end-to-end import test on PGlite (npm test)
```

## 4. Local setup

1. **Create a Supabase project** (region: Mumbai `ap-south-1` recommended).
2. **Run the migration**: Supabase Dashboard → SQL Editor → paste
   `supabase/migrations/20261012000001_initial_schema.sql` → Run.
   (Or with the Supabase CLI: `supabase link --project-ref <ref>` then `supabase db push`.)
3. **Create the agent login**: Dashboard → Authentication → Users → *Add user* (email + strong password, "Auto confirm").
   Then in SQL Editor:
   ```sql
   insert into public.admin_users (user_id, full_name)
   select id, 'Jayesh Sharma' from auth.users where email = 'agent@example.com';

   insert into public.agency_codes (code, label) values
     ('0088487J', 'Master Excel agency'),
     ('0247287J', 'LIC0247287J');
   ```
   Only users in `admin_users` can read or change any data (enforced by RLS).
4. **Disable public sign-ups**: Authentication → Providers → Email → turn off "Allow new users to sign up".
5. **Environment**: `cp .env.example .env.local` and fill in the three Supabase values (URL, publishable key, secret key).
6. Install and run:
   ```bash
   npm install
   npm run dev        # http://localhost:3000
   ```
7. Sign in at `/login` (email or username). Your public portfolio is at `/`; edit your details in `lib/agent-profile.ts`.

## 5. First data load

1. **Import Master Excel** → upload the Excel Master Report → review → *Apply import*.
   Policies with the same name + DOB are grouped under one customer.
2. **Premium Due List** → upload the monthly `Premdue-YYYYMM-…pdf` → review F.U.P. changes, conflicts and new-policy
   candidates → apply.
3. **Commission Bills** → upload one or more `CM-…pdf` files → apply.
4. **Portal Access** → enter each customer's confirmed email and switch access on.

## 6. Business rules implemented

**Matching** — always `Agency Code + Policy No.` (never name). Agency codes are normalised by removing the `LIC` prefix
(`LIC0247287J` = `0247287J`). Policy numbers stay strings.

**Data source priority**

| Source | May change | Never does |
|---|---|---|
| Excel Master | All policy fields, customer DOB / mobile / address | Clear a stored value with an empty cell; move F.U.P. backwards |
| Premium Due List | F.U.P. (taken exactly as printed) + latest due info (month, flag, installments, total) | Calculate F.U.P. by adding months; change mode / premium / plan (differences shown as notes) |
| Commission Bill | Nothing on the policy — rows stored in `commission_entries` | Change F.U.P. because DueDt / Adj.Date differ (a note is shown instead) |

**Classification** — every row becomes one of: New policy, Unchanged, Changes, F.U.P. update, Unmatched, Duplicate,
Invalid, Conflict, Review.

- Due-list F.U.P. **later** than stored → proposed update (approved by default).
- Due-list F.U.P. **earlier** than stored → **Conflict**, needs your decision.
- D.o.C or name very different from the stored policy → Review.
- Policy not in master (from a due list) → New-policy candidate, needs explicit approval; created **without** a customer link.
- Same policy twice in one file: identical → Duplicate; different → Conflict (approve only one).
- Rows that cannot be read confidently (or where TotPrem ≠ InstPrem × Due + GST) → never guessed, shown with the raw text.
- Extracted totals are cross-checked against the PDF grand total; a mismatch is shown as a warning.

**Safety**
- Uploading never changes data; everything goes to `import_staging_records` first.
- `apply_import_batch()` runs in one Postgres transaction, re-checks that every stored value still equals the value you
  reviewed (optimistic concurrency) and writes `policy_update_history` rows linked to the import and staging record.
- Idempotency: the same file (SHA-256) cannot be staged twice; a commission batch (agency + month + batch no.) can only be
  applied once; commission rows have a unique key; re-uploading a due list yields "Unchanged".

**Assumptions to confirm** (documented, easy to change)
1. Dates in all sources are day-first (`dd/mm/yyyy`).
2. F.U.P. is a month; the Excel day equals the D.O.C. day, so due date = F.U.P. month + D.O.C. day.
3. `name + DOB` is enough to group policies into one customer (merge/split tools exist for exceptions).
4. Due-list policies not in the master are created unlinked, because the due list has no DOB.
5. The PDF footer agent code is ignored (one sample had a typo `LIC0247487J`); the header is used.

## 7. Customer portal security

- Sign-in: policy number + date of birth (OTP was removed by the agent's choice). Anyone who knows both can view that
  customer's policies, so only customers switched on in **Portal Access** can sign in, and every failure shows the same message.
- Rate limits (Postgres-backed, work across serverless instances): customer sign-in 10 / 15 min per IP and 5 per policy
  number; agent login 10 / 15 min per IP and 5 per email/username.
- Session: random 256-bit token in an `HttpOnly`, `Secure`, `SameSite=Strict` cookie scoped to `/portal`, stored hashed,
  2-hour lifetime, revoked on logout or when the agent turns access off. No identifiers in URLs.
- Portal data is read server-side, filtered by the session's customer id only.

## 8. Deployment (Vercel + Supabase)

1. Push the repository to GitHub (the `.gitignore` excludes `.env*`, PDFs and Excel files).
2. Vercel → *New Project* → import the repo. Framework: Next.js. Node.js version: 22.x.
3. Add every variable from `.env.example` in Project → Settings → Environment Variables (Production + Preview).
   `SUPABASE_SERVICE_ROLE_KEY` must **not** have the `NEXT_PUBLIC_` prefix.
4. Deploy. In Supabase → Authentication → URL Configuration, set Site URL to the Vercel domain.
5. Supabase production checklist: enable PITR or daily backups (Pro plan), turn on "Leaked password protection",
   keep sign-ups disabled, enforce SSL, and review *Advisors → Security* (all tables have RLS).

Upload limit is 4 MB per file (Vercel request limit is 4.5 MB). LIC PDFs and the master Excel are far smaller.

## 9. Backup, recovery and data retention

- **Backups**: Supabase Pro takes daily backups (7 days); enable Point-in-Time Recovery for finer recovery. Additionally,
  export monthly: `pg_dump "$SUPABASE_DB_URL" -Fc -f policydesk-$(date +%F).dump` and keep the file encrypted offline.
- **Original files**: every uploaded file is stored in the private `imports` bucket (`<batch-id>/<filename>`), linked from
  the import page, so any import can be traced and re-checked.
- **Recovery**: restore from Supabase backup/PITR, or `pg_restore --clean -d "$DB_URL" policydesk-YYYY-MM-DD.dump`.
  A wrong import can be corrected field-by-field using the policy history (previous values are recorded).
- **Retention (suggested)**: keep policies, history and commission entries for the life of the policy + 8 years;
  purge revoked/expired `customer_sessions` older than 30 days and
  `rate_limits` older than 1 day. Example (schedule with Supabase `pg_cron`):
  ```sql
    delete from public.customer_sessions where expires_at < now() - interval '30 days';
  delete from public.rate_limits where window_start < now() - interval '1 day';
  ```

## 10. Moving to a new Supabase account (storage full / new project)

Use this when the Supabase project is full (free plan: 500 MB database, 1 GB file storage — see Dashboard → Project
Settings → Usage) or you want to move to another account. Nothing is lost if you follow the steps in order.

> First check if you can simply free space or upgrade: audit logs already delete themselves after 15 days, and old
> uploaded import files can be deleted from Storage → `imports`. Upgrading the same project to Pro needs no migration.

**Step 1 — Freeze changes.** Don't import files or edit data on the old project until the move is finished
(anything changed after the backup is not in it).

**Step 2 — Download the backup.** Sign in → **Backup** (sidebar) → **Download full backup**. You get
`policy-desk-backup-full-YYYY-MM-DD.sql` containing:
- the complete schema (every file in `supabase/migrations`, in order — tables, RLS, functions, the audit-log cron job),
- all data (customers, policies, families, history, imports, due-list and commission rows, reminders, survival benefits,
  marked statuses, audit log),
- the agent login accounts (so your username and password keep working).

Also download **Data only** as a second copy. Keep both files private (they hold customer data and password hashes).
Not included: uploaded original files in Storage (optional, see step 6) and short-lived sessions / rate limits.

**Step 3 — Create the new project.** supabase.com → New project (region Mumbai `ap-south-1`), choose and save a strong
database password. Wait until it is ready.

**Step 4 — Restore.** Pick one:
- *Small file (a few MB):* Dashboard → SQL Editor → New query → paste the whole file → **Run**.
- *Any size (recommended):* install PostgreSQL client tools (`psql`), copy the connection string from
  Project Settings → Database → Connection string → URI, then run:
  ```bash
  psql "postgresql://postgres:<DB-PASSWORD>@db.<new-project-ref>.supabase.co:5432/postgres" -v ON_ERROR_STOP=1 -f policy-desk-backup-full-YYYY-MM-DD.sql
  ```
The file runs as **one transaction**: if anything fails, nothing is written — fix the cause and run it again.
It is also safe to run twice (rows that already exist are skipped).

**Step 5 — Check the numbers.** In the new project's SQL Editor run the query below and compare with the old project
(the Backup page also lists the row count of every table):
```sql
select 'customers' t, count(*) from public.customers union all
select 'policies', count(*) from public.policies union all
select 'policy_update_history', count(*) from public.policy_update_history union all
select 'survival_benefits', count(*) from public.survival_benefits union all
select 'commission_entries', count(*) from public.commission_entries union all
select 'premium_reminders', count(*) from public.premium_reminders;
```

**Step 6 — (Optional) copy uploaded files.** Old project → Storage → `imports` → download the folders you want to
keep → new project → Storage → `imports` (the bucket is created by the restore) → upload with the same folder names.
The app works without them; they are only the original PDFs/Excels for traceability.

**Step 7 — Point the app at the new project.** New project → Project Settings → API, copy the URL, the publishable
(anon) key and the secret (service role) key, and replace them in:
- `.env.local` on your computer: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` (or
  `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`), `SUPABASE_SERVICE_ROLE_KEY`;
- Vercel → Project → Settings → Environment Variables (same three) → **Redeploy**.

**Step 8 — Settings on the new project.** Authentication → Providers → Email: turn off "Allow new users to sign up";
Authentication → URL Configuration: set the Site URL to your website; Database → Extensions: `pg_cron` should be on
(the restore enables it for the 15-day audit-log cleanup).

**Step 9 — Test.** Agent login, Dashboard numbers, open a few policies, customer portal login (policy number + DOB),
an Excel export. Then keep the **old project untouched for at least a week** before deleting it.

## 11. Scripts

```bash
npm run dev         # development server
npm run build       # production build
npm run typecheck   # TypeScript
npm test            # parser tests + end-to-end import/apply test (PGlite, no Supabase needed)
```
