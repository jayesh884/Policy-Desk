import { requireAdmin } from "@/lib/auth/admin";
import { Card, CardContent, CardHeader } from "@/components/ui/primitives";
import { PageHeader } from "@/components/ui/misc";
import { NewCustomerForm } from "@/components/customers/new-customer-form";

export const metadata = { title: "Add customer" };

export default async function NewCustomerPage() {
  const { supabase } = await requireAdmin();
  const { data: codes } = await supabase.from("agency_codes").select("code").order("code");
  return (
    <>
      <PageHeader
        title="Add customer"
        description="Customer profile and their policy in one step. Required: name, date of birth and policy number."
        back={{ href: "/customers", label: "Customers" }}
      />
      <Card className="max-w-3xl">
        <CardHeader />
        <CardContent>
          <NewCustomerForm agencyCodes={(codes ?? []).map((c) => c.code as string)} />
        </CardContent>
      </Card>
    </>
  );
}
