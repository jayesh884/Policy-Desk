import { Card, CardContent, CardHeader } from "@/components/ui/primitives";
import { PageHeader } from "@/components/ui/misc";
import { CustomerForm } from "@/components/customers/customer-form";

export const metadata = { title: "Add customer" };

export default function NewCustomerPage() {
  return (
    <>
      <PageHeader title="Add customer" back={{ href: "/customers", label: "Customers" }} />
      <Card className="max-w-3xl">
        <CardHeader />
        <CardContent>
          <CustomerForm />
        </CardContent>
      </Card>
    </>
  );
}
