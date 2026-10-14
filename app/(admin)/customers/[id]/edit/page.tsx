import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth/admin";
import { Card, CardContent, CardHeader } from "@/components/ui/primitives";
import { PageHeader } from "@/components/ui/misc";
import { CustomerForm } from "@/components/customers/customer-form";

export const metadata = { title: "Edit customer" };

export default async function EditCustomerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { supabase } = await requireAdmin();
  const { data: c } = await supabase.from("customers").select("*").eq("id", id).maybeSingle();
  if (!c) notFound();

  return (
    <>
      <PageHeader title="Edit customer" back={{ href: `/customers/${id}`, label: c.full_name }} />
      <Card className="max-w-3xl">
        <CardHeader />
        <CardContent>
          <CustomerForm
            customerId={id}
            defaults={{
              full_name: c.full_name,
              date_of_birth: c.date_of_birth ?? "",
              mobile_number: c.mobile_number ?? "",
              email: c.email ?? "",
              address: c.address ?? "",
              is_active: c.is_active,
            }}
          />
        </CardContent>
      </Card>
    </>
  );
}
