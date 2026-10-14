import { requireAdmin } from "@/lib/auth/admin";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/primitives";
import { PageHeader } from "@/components/ui/misc";
import { AgencyCodes, ProfileForm, SmtpTest } from "@/components/settings/settings-forms";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const { supabase, fullName, email } = await requireAdmin();
  const { data: codes } = await supabase.from("agency_codes").select("code, label, is_active").order("code");
  const smtpConfigured = Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASSWORD && process.env.SMTP_FROM);

  return (
    <>
      <PageHeader title="Settings" />
      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Agency codes</CardTitle>
            <CardDescription>
              Codes are stored without the “LIC” prefix. Imports match policies by agency code + policy number.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <AgencyCodes codes={codes ?? []} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Your account</CardTitle>
          </CardHeader>
          <CardContent>
            <ProfileForm name={fullName} email={email} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Email (OTP) delivery</CardTitle>
          </CardHeader>
          <CardContent>
            <SmtpTest configured={smtpConfigured} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Data & privacy</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm text-muted-foreground">
            <p>All tables use Row Level Security; only agent accounts listed in admin_users can read data.</p>
            <p>Original uploaded files are kept in the private “imports” storage bucket for traceability.</p>
            <p>See README for backup, recovery and data-retention procedures.</p>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
