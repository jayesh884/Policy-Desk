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
| Dashboard | Customers, policies, dues this month / overdue, F.U.P. updates, imports awaiting approval, annualised premium, charts (F.U.P. by month, payment modes, commission trend) |
| Customers | Search (name / mobile / policy no.), server-side pagination, create / edit, merge duplicate profiles, all policies per customer |
| Policy Master | Filters (mode, F.U.P. status, agency code, unlinked), detail page with update history, due-list history and commission entries, manual correction with mandatory reason, link to customer |
| Imports | Excel Master, Premium Due List PDF, Commission Bill PDF → staging → review (old vs new, conflicts) → atomic apply. CSV report, original file kept |
| Upcoming Dues | Policies by F.U.P. with due date (F.U.P. month + D.O.C. day), arrears from latest due list |
| History & audit | Field-level policy history (old → new, source import, user, reason) and audit log of admin + portal events |
| Customer portal | Policy number + DOB → 6-digit **email OTP over SMTP** → session limited to that customer's policies |
| Mobile | Fixed bottom navigation (Home, Customers, Policies, Imports, More), safe-area padding, card layouts for tables, bottom-sheet dialogs |

## 2. Tech stack

Next.js 15 (App Router, Server Components, Server Actions, Route Handlers) · TypeScript (strict) · Supabase Postgres + Auth +
Storage · Tailwind CSS 3 · shadcn/ui-style components on Radix · Lucide · React Hook Form + Zod · TanStack Table · Recharts ·
SheetJS (Excel/CSV) · unpdf/pdf.js (PDF text with positions) · Nodemailer (SMTP OTP).

**Node.js 22 or newer is required** (Supabase JS and unpdf require it; Vercel uses Node 22 by default). `.node-version` pins 22.

## 3. Project structure

```
app/
  (admin)/            dashboard, customers, policies, imports, dues, fup-history, audit-logs, portal-access, settings, more
  login/              agent sign-in (Supabase Auth, email + password)
  portal/             customer portal (policy no. + DOB → email OTP → policies)
components/           ui/ (design system), layout/ (sidebar + bottom nav), customers/, policies/, imports/, dashboard/
lib/
  importers/          excel-master.ts, premium-due-list.ts, commission-bill.ts, pdf-text.ts, file-validation.ts
  services/           reconcile.ts (classification engine), imports.ts (staging), audit, rate-limit, mailer
  auth/               admin guard, customer session + OTP hashing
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
5. **Environment**: `cp .env.example .env.local` and fill in values (see comments in the file).
   - `CUSTOMER_OTP_SECRET`: `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`
   - SMTP: for Gmail use `smtp.gmail.com:587`, `SMTP_SECURE=false`, and a Google **App Password** (2-step verification
     must be on). Any SMTP provider works (Zoho, Outlook, Brevo, Amazon SES…).
6. Install and run:
   ```bash
   npm install
   npm run dev        # http://localhost:3000
   ```
7. Sign in at `/login`, open **Settings → Send test email** to confirm SMTP works.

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

- Step 1: policy number + DOB. The response is identical whether or not the details match (no account enumeration).
- Step 2: a 6-digit code is emailed **only** to the address the agent confirmed in Portal Access. Codes are HMAC-hashed,
  expire in 10 minutes, allow 5 attempts, and at most 3 codes per customer per 15 minutes.
- Rate limits (Postgres-backed, work across serverless instances): sign-in start 10 / 15 min per IP and 5 per policy;
  verification 20 / 15 min per IP; agent login 10 / 15 min per IP and 5 per email.
- Session: random 256-bit token in an `HttpOnly`, `Secure`, `SameSite=Strict` cookie scoped to `/portal`, stored hashed,
  2-hour lifetime, revoked on logout or when the agent turns access off. No identifiers in URLs.
- Portal data is read server-side, filtered by the session's customer id only.

## 8. Deployment (Vercel + Supabase)

1. Push the repository to GitHub (the `.gitignore` excludes `.env*`, PDFs and Excel files).
2. Vercel → *New Project* → import the repo. Framework: Next.js. Node.js version: 22.x.
3. Add every variable from `.env.example` in Project → Settings → Environment Variables (Production + Preview).
   `SUPABASE_SERVICE_ROLE_KEY`, `CUSTOMER_OTP_SECRET` and SMTP values must **not** have the `NEXT_PUBLIC_` prefix.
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
  purge `customer_otp_challenges` older than 7 days, revoked/expired `customer_sessions` older than 30 days and
  `rate_limits` older than 1 day. Example (schedule with Supabase `pg_cron`):
  ```sql
  delete from public.customer_otp_challenges where created_at < now() - interval '7 days';
  delete from public.customer_sessions where expires_at < now() - interval '30 days';
  delete from public.rate_limits where window_start < now() - interval '1 day';
  ```

## 10. Scripts

```bash
npm run dev         # development server
npm run build       # production build
npm run typecheck   # TypeScript
npm test            # parser tests + end-to-end import/apply test (PGlite, no Supabase needed)
```
