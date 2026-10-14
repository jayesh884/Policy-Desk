import { requireAdmin } from "@/lib/auth/admin";
import { Card, CardContent, CardHeader } from "@/components/ui/primitives";
import { PageHeader } from "@/components/ui/misc";
import { PolicyForm } from "@/components/policies/policy-form";

export const metadata = { title: "Add policy" };

export default async function NewPolicyPage({ searchParams }: { searchParams: Promise<{ customer?: string }> }) {
  const sp = await searchParams;
  const { supabase } = await requireAdmin();
  const [{ data: codes }, { data: customer }] = await Promise.all([
    supabase.from("agency_codes").select("code").eq("is_active", true).order("code"),
    sp.customer && /^[0-9a-f-]{36}$/.test(sp.customer)
      ? supabase.from("customers").select("id, full_name, date_of_birth, mobile_number").eq("id", sp.customer).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  return (
    <>
      <PageHeader title="Add policy" back={{ href: "/policies", label: "Policy Master" }} />
      <Card className="max-w-3xl">
        <CardHeader />
        <CardContent>
          <PolicyForm agencyCodes={(codes ?? []).map((c) => c.code)} customer={customer} />
        </CardContent>
      </Card>
    </>
  );
}
