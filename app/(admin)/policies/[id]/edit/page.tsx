import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth/admin";
import { Card, CardContent, CardHeader } from "@/components/ui/primitives";
import { PageHeader } from "@/components/ui/misc";
import { PolicyForm } from "@/components/policies/policy-form";

export const metadata = { title: "Correct policy" };

export default async function EditPolicyPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { supabase } = await requireAdmin();
  const { data: p } = await supabase
    .from("policies")
    .select("*, customers(id, full_name, date_of_birth, mobile_number, email)")
    .eq("id", id)
    .maybeSingle();
  if (!p) notFound();
  const { data: codes } = await supabase.from("agency_codes").select("code").order("code");
  const agencyCodes = [...new Set([p.agency_code, ...(codes ?? []).map((c) => String(c.code))])];

  return (
    <>
      <PageHeader
        title="Correct policy"
        description="Every change is recorded in the policy history with your reason."
        back={{ href: `/policies/${id}`, label: `Policy ${p.policy_number}` }}
      />
      <Card className="max-w-3xl">
        <CardHeader />
        <CardContent>
          <PolicyForm
            policyId={id}
            agencyCodes={agencyCodes}
            customer={p.customers as never}
            defaults={{
              agency_code: p.agency_code,
              policy_number: p.policy_number,
              policyholder_name: p.policyholder_name,
              fup_month: p.first_unpaid_premium ? p.first_unpaid_premium.slice(0, 7) : "",
              sum_assured: p.sum_assured ?? "",
              plan_term_premium_term: p.plan_term_premium_term ?? "",
              date_of_commencement: p.date_of_commencement ?? "",
              maturity_date: p.maturity_date ?? "",
              payment_mode: p.payment_mode ?? "",
              premium_amount: p.premium_amount ?? "",
              policy_status: p.policy_status ?? "",
              maturity_amount: p.maturity_amount ?? "",
              age100_benefit: p.age100_benefit ?? "",
              last_premium_date: p.last_premium_date ?? "",
              nominee_name: p.nominee_name ?? "",
              nominee_relation: p.nominee_relation ?? "",
              nominee_age: p.nominee_age ?? "",
              contact_mobile: (p.customers as { mobile_number: string | null } | null)?.mobile_number ?? "",
              contact_email: (p.customers as { email: string | null } | null)?.email ?? "",
              reason: "",
            }}
          />
        </CardContent>
      </Card>
    </>
  );
}
