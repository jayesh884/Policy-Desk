# Agent "Forgot password" (OTP) — setup checklist

**Status:** on hold. Code is not written yet. Finish the steps below, then tell Claude "done", and the
"Forgot password?" screens will be built.

**What we are building:** agent login page → "Forgot password?" → enter email → a **6-digit OTP**
arrives by email (sent through **Resend**) → enter OTP + new password → signed in.
Customers stay on **policy number + date of birth** (no password, no OTP).

Approach: Supabase Auth's built-in password-recovery OTP, with Supabase sending email through
Resend's SMTP. Supabase handles OTP expiry, rate limits and wrong-OTP attempts.

---

## Step 1 — Resend: replace the API key (important)

The old key (`re_GyH5…`) was pasted in a chat, so treat it as leaked.

1. Open <https://resend.com> → **API Keys**.
2. **Delete** the old key.
3. **Create API Key** → name: `policy-desk-smtp` → permission: **Sending access** → create.
4. Copy the new key **once** and keep it safe (a password manager is best).
   - Do **not** paste it in chat, code, WhatsApp or screenshots.
   - It goes only into Supabase (Step 3). If you want it in the project too, put it in
     `.env.local` as `RESEND_API_KEY=...` (that file is not committed to git).

✅ Done when: old key deleted, new key saved.

---

## Step 2 — Resend: verify your domain

`onboarding@resend.dev` can only send to your own Resend login email, so a verified domain is needed.

1. Resend → **Domains** → **Add Domain** → enter your domain (e.g. `yourdomain.in`).
   - Tip: use a sub-domain such as `mail.yourdomain.in` so your main domain's email is untouched.
2. Resend shows **DNS records** (usually 1 MX + 2–3 TXT for SPF/DKIM).
3. Log in where you bought the domain (GoDaddy / Hostinger / Namecheap / Cloudflare …) → **DNS
   settings** → add each record exactly as shown (type, name/host, value).
4. Back in Resend click **Verify**. It can take 5 minutes to a few hours.

✅ Done when: the domain shows **Verified** in Resend.

> No domain yet? Buy a cheap `.in` / `.com` domain first, or tell Claude — we can discuss options.

---

## Step 3 — Supabase: send auth emails through Resend (SMTP)

1. Open <https://supabase.com/dashboard> → your project → **Authentication** → **Emails** →
   **SMTP Settings** (older dashboards: Project Settings → Auth → SMTP).
2. Turn on **Enable Custom SMTP** and fill in:

   | Field | Value |
   |---|---|
   | Sender email | `noreply@yourdomain.in` (must be on the verified domain) |
   | Sender name | `Policy Desk` (or your name) |
   | Host | `smtp.resend.com` |
   | Port | `465` |
   | Username | `resend` |
   | Password | the **new** Resend API key from Step 1 |
   | Minimum interval between emails | `60` seconds (default is fine) |

3. **Save**.

✅ Done when: settings saved without an error.

---

## Step 4 — Supabase: OTP in the "Reset Password" email

1. Supabase → **Authentication** → **Emails** → **Templates** → **Reset Password**
   (sometimes called "Reset password for user").
2. **Subject:** `Your Policy Desk password reset code`
3. **Body** — replace everything with:

```html
<div style="font-family:Arial,Helvetica,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#111">
  <h2 style="margin:0 0 8px">Reset your password</h2>
  <p style="margin:0 0 16px;color:#444">Use this code in Policy Desk to set a new password:</p>
  <p style="font-size:32px;font-weight:bold;letter-spacing:8px;margin:0 0 16px">{{ .Token }}</p>
  <p style="margin:0 0 8px;color:#444">The code expires soon. If you did not ask for this, ignore this email — your password stays the same.</p>
  <p style="margin:24px 0 0;color:#888;font-size:12px">Policy Desk · LIC Agent Portal</p>
</div>
```

   `{{ .Token }}` must stay exactly like that — Supabase replaces it with the 6-digit code.
4. **Save**.

✅ Done when: the template is saved with `{{ .Token }}` in it.

---

## Step 5 — Supabase: OTP expiry and limits (recommended)

1. Supabase → **Authentication** → **Providers** → **Email** (or **Auth settings**):
   - **Email OTP Expiration:** `900` seconds (15 minutes) instead of the default 3600.
   - **Email OTP Length:** `6`.
2. Supabase → **Authentication** → **Rate Limits**:
   - **Emails sent per hour:** `30` is plenty (you need ~10–15 a month).

✅ Done when: saved.

---

## Step 6 — Quick test (before telling Claude)

1. Supabase → **Authentication** → **Users** → find your agent user → **⋯** → **Send password recovery**.
2. Check your inbox (and spam): the email should come **from your domain** and show a **6-digit code**.
3. Ignore the code — the app screens come next. If the mail does not arrive, check Resend → **Emails**
   / **Logs** for the error, and re-check Steps 2–3.

✅ Done when: the OTP email reached your inbox from your own domain.

---

## Step 7 — Tell Claude

Send: "password reset setup done" (no keys, no screenshots of keys). Claude will then build:

- "Forgot password?" link on the agent login page
- Screen 1: enter email → OTP sent (same message whether or not the email exists)
- Screen 2: enter OTP + new password (min 8 characters, typed twice) → signed in to the dashboard
- Only agents in `admin_users` can use the app after reset, as today

---

## Free-plan notes

- **Resend free:** about 3,000 emails/month, 100/day, 1 domain — far above ~10–15 OTPs a month.
  Check <https://resend.com/pricing> for current limits.
- **Supabase free:** the project **pauses after ~7 days without use**; open the dashboard and click
  **Restore** if that happens (data is kept). Download a backup from the app's **Backup** page now and then —
  the free plan has no downloadable daily backups.
- If the Resend key or domain changes later, update the **Password** / **Sender email** in Step 3,
  otherwise reset emails stop (normal login keeps working).
