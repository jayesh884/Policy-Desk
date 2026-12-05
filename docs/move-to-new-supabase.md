# Naye Supabase account pe poora database le jaana

Is checklist ko upar se neeche tak follow karo. Har step ke aage ☐ ko ☑ karte jao.

## Kya-kya jaata hai, kaise

| Cheez | Kaise jaati hai |
|---|---|
| Saare tables, columns, functions, RLS rules, cron job, storage buckets | ZIP ke andar `.sql` file (saari migrations) |
| Saara data (customers, policies, leads, history, templates…) | ZIP ke andar `.sql` file |
| Agent login (same email + same password) | ZIP ke andar `.sql` file (password hash ke saath) |
| Uploaded files (lead documents/photos, WhatsApp images, import files) | ZIP ke andar `storage/` folder, jo **haath se upload** karna hai (Step 6) |
| Excel copy (sirf padhne ke liye) | ZIP ke andar `.xlsx` |
| Supabase dashboard ki settings (Auth URLs, SMTP, email templates) | **Backup me nahi aati.** Step 2 me note karo, Step 7 me wapas daalo |
| Customer portal ke chalu login (sessions) | Nahi jaate. Customers ko ek baar dobara login karna hoga |

## A. Purane project se (migration ke din)

☐ **1. ZIP backup lo.** Ise apne PC pe `npm run dev` chala ke `http://localhost:3000/backup` se lo. Vercel pe badi file me time/size limit lag sakti hai, local pe koi limit nahi hai.
   Backup page → **Download full backup (ZIP)**. ZIP kholke check karo ki `.sql`, `.xlsx`, `storage/` aur `README-RESTORE.txt` sab hain. Backup page pe har table ke rows ki ginti ka screenshot bhi le lo.

☐ **2. Dashboard settings note karo** (purana Supabase project → screenshot le lo):
- Authentication → **URL Configuration**: Site URL + Redirect URLs
- Authentication → **Emails / SMTP Settings** (agar Resend/SMTP lagaya hai): host, port, user, sender email
- Authentication → **Email Templates** (agar badle hain)
- Authentication → **Sign In / Providers**: Email provider ki settings (confirm email on/off, OTP expiry, password length)

☐ Backup lene ke baad purane app me **koi naya data mat daalo**, warna wo naye project me nahi jayega.

## B. Naya project

☐ **3. Naya project banao** (supabase.com → New project). Region purane wala hi rakho (jaise Mumbai). Database password kahin safe likh lo.

☐ **4. Extensions check karo:** Database → Extensions → `pg_cron`, `pg_trgm`, `pgcrypto`. SQL file inhe khud on kar deti hai, bas agar Step 5 me extension ka error aaye to yahan se on karke dobara chalao.

☐ **5. SQL file chalao.**
- Chhoti file (kuch MB): SQL Editor → New query → poori file paste karo → **Run**.
- Badi file: Project ka **Connect** button → connection string copy karo, phir PC pe ye chalao:
  ```
  psql "postgresql://postgres.xxxx:PASSWORD@aws-0-ap-south-1.pooler.supabase.com:5432/postgres" -f policy-desk-backup-full-YYYY-MM-DD.sql
  ```
- Poori file ek transaction me chalti hai. Koi error aaya to kuch bhi save nahi hota, error theek karke dobara chalao.

☐ **6. Files upload karo:** Storage me 3 bucket ban chuke honge: `imports`, `lead-files`, `message-images`. Har bucket kholo aur ZIP ke `storage/<bucket>/` folder ke andar ki saari files/folders **same naam se** upload karo (drag & drop).

☐ **7. Dashboard settings wapas daalo** (jo Step 2 me note ki thi). Site URL aur Redirect URLs me apna Vercel URL (`https://policydeskdegef.vercel.app`) aur `http://localhost:3000` dono daalna.

## C. App ko naye project se jodo

☐ **8. Keys lo:** naya project → Project Settings → API (API Keys):
- Project URL → `NEXT_PUBLIC_SUPABASE_URL`
- anon / publishable key → `NEXT_PUBLIC_SUPABASE_ANON_KEY` (ya `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`)
- service_role / secret key → `SUPABASE_SERVICE_ROLE_KEY` (ye kabhi kisi ko mat dena)

☐ **9. Dono jagah badlo:**
- PC: `.env.local` me teeno values badlo, phir `npm run dev` restart karo.
- Vercel: Project → Settings → **Environment Variables** me teeno badlo → Deployments → latest → **Redeploy**.

## D. Check karo (kuch miss na ho)

☐ Agent login purane email/password se ho raha hai
☐ Backup page pe har table ke rows ki ginti purane screenshot se match karti hai
☐ Ek lead kholke uska document/photo khulta hai
☐ Settings → WhatsApp message images dikh rahi hain
☐ Ek policy kholke history dikh rahi hai, Dues page sahi hai
☐ Customer portal pe ek customer login kar pa raha hai
☐ SQL Editor me `select jobname, schedule from cron.job;` chalao, `purge-old-audit-logs` dikhna chahiye
☐ Naye project se ek **naya ZIP backup** lo aur rakh lo

☐ Purana project **1-2 hafte tak delete mat karo**. Sab theek chale, uske baad hi Pause/Delete karna.
