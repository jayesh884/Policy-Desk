import Link from "next/link";
import { redirect } from "next/navigation";
import { MailCheck } from "lucide-react";
import { getCustomerSession, readChallengeCookie } from "@/lib/auth/customer-session";
import { VerifyForm } from "./verify-form";

export const metadata = { title: "Enter code" };

export default async function PortalVerifyPage() {
  if (await getCustomerSession()) redirect("/portal/policies");
  if (!(await readChallengeCookie())) redirect("/portal");
  return (
    <div className="mx-auto max-w-md">
      <span className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-accent text-primary">
        <MailCheck className="h-5 w-5" />
      </span>
      <h1 className="text-2xl font-semibold tracking-tight">Check your email</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        If your details match our records and portal access is enabled, we have sent a 6-digit code to your registered email. The
        code is valid for 10 minutes.
      </p>
      <div className="mt-6 rounded-xl border bg-card p-5 shadow-card">
        <VerifyForm />
      </div>
      <p className="mt-4 text-sm text-muted-foreground">
        Didn&apos;t receive it? Check your spam folder, or{" "}
        <Link href="/portal" className="text-primary underline">
          start again
        </Link>
        .
      </p>
    </div>
  );
}
