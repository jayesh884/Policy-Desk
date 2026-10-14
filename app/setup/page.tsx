import { redirect } from "next/navigation";
import { Settings2 } from "lucide-react";

export const dynamic = "force-dynamic";
export const metadata = { title: "Setup required" };

const REQUIRED = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  "SUPABASE_SERVICE_ROLE_KEY",
  "CUSTOMER_OTP_SECRET",
  "SMTP_HOST",
  "SMTP_USER",
  "SMTP_PASSWORD",
  "SMTP_FROM",
];

/** Shown when environment variables are missing. Lists names only, never values. */
export default function SetupPage() {
  const missing = REQUIRED.filter(
    (k) => !process.env[k] && !(k === "NEXT_PUBLIC_SUPABASE_ANON_KEY" && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY),
  );
  if (missing.length === 0) redirect("/login");
  return (
    <div className="flex min-h-dvh items-center justify-center bg-background px-4 py-10">
      <div className="w-full max-w-lg rounded-xl border bg-card p-6 shadow-card">
        <Settings2 className="mb-3 h-8 w-8 text-primary" />
        <h1 className="text-xl font-semibold">Setup required</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Create a <code className="rounded bg-muted px-1">.env.local</code> file in the project folder (copy{" "}
          <code className="rounded bg-muted px-1">.env.example</code>), fill in these values, then restart{" "}
          <code className="rounded bg-muted px-1">npm run dev</code>.
        </p>
        <ul className="mt-4 space-y-1.5 text-sm">
          {missing.map((k) => (
            <li key={k} className="rounded-md bg-red-50 px-3 py-1.5 font-mono text-red-700">
              {k}
            </li>
          ))}
        </ul>
        <p className="mt-4 text-xs text-muted-foreground">
          Supabase values: Dashboard → Project Settings → API. See README section 4 for SMTP and the OTP secret.
        </p>
      </div>
    </div>
  );
}
