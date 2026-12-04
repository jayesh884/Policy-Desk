import { requireAdmin } from "@/lib/auth/admin";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/primitives";
import { PageHeader } from "@/components/ui/misc";
import { AgencyCodes, ProfileForm } from "@/components/settings/settings-forms";
import { AgentDetailsForm } from "@/components/settings/agent-details-form";
import { AGENT, formatPhone } from "@/lib/agent-profile";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const { supabase, fullName, email } = await requireAdmin();
  const [{ data: codes }, { data: agent }] = await Promise.all([
    supabase.from("agency_codes").select("code, label, is_active").order("code"),
    supabase.from("agent_settings").select("agent_name, agent_code, branch, licence_no, licence_expiry, mobile").maybeSingle(),
  ]);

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
        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle>Agent details for lead PDFs</CardTitle>
            <CardDescription>Saved once and printed on every “Create New Lead” PDF.</CardDescription>
          </CardHeader>
          <CardContent>
            <AgentDetailsForm
              initial={{
                agent_name: agent?.agent_name ?? AGENT.name,
                agent_code: agent?.agent_code ?? (codes?.[0]?.code as string | undefined) ?? "",
                branch: agent?.branch ?? "",
                licence_no: agent?.licence_no ?? "",
                licence_expiry: agent?.licence_expiry ?? "",
                mobile: agent?.mobile ?? AGENT.phones[0],
              }}
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Agent profile</CardTitle>
            <CardDescription>Shown on your portfolio website, PDF exports and WhatsApp messages.</CardDescription>
          </CardHeader>
          <CardContent>
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div><dt className="text-xs text-slate-500">Name</dt><dd className="font-medium">{AGENT.name}</dd></div>
              <div><dt className="text-xs text-slate-500">Designation</dt><dd className="font-medium">{AGENT.designation}</dd></div>
              <div><dt className="text-xs text-slate-500">Phone</dt><dd className="font-medium">{AGENT.phones.map(formatPhone).join(" · ")}</dd></div>
              <div><dt className="text-xs text-slate-500">Email</dt><dd className="font-medium break-all">{AGENT.email}</dd></div>
            </dl>
            <p className="mt-3 text-xs text-slate-400">To change these, edit lib/agent-profile.ts.</p>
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
