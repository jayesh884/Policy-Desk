import { redirect } from "next/navigation";
import { LogOut } from "lucide-react";
import { getCustomerSession } from "@/lib/auth/customer-session";
import { createServiceClient } from "@/lib/supabase/service";
import { Button } from "@/components/ui/button";
import { PolicyViewer, type PortalPolicy } from "./policy-viewer";
import { portalLogoutAction } from "../actions";
import { dueDateFromFup } from "@/lib/utils/normalize";

export const metadata = { title: "My policies" };

export default async function PortalPoliciesPage() {
  const session = await getCustomerSession();
  if (!session) redirect("/portal");

  // Service-role read, strictly scoped to the verified customer's id.
  const svc = createServiceClient();
  const [{ data: customer }, { data: policies }] = await Promise.all([
    svc.from("customers").select("full_name").eq("id", session.customerId).single(),
    svc
      .from("policies")
      .select(
        "id, policy_number, policyholder_name, plan_term_premium_term, plan_number, policy_term, premium_paying_term, sum_assured, premium_amount, payment_mode, first_unpaid_premium, date_of_commencement, due_list_month, due_list_installments, due_list_total_premium, due_list_flag, maturity_date, policy_status",
      )
      .eq("customer_id", session.customerId)
      .order("date_of_commencement", { ascending: true }),
  ]);

  const data: PortalPolicy[] = (policies ?? []).map((p) => ({
    key: p.id,
    policy_number: p.policy_number,
    policyholder_name: p.policyholder_name,
    plan_term_premium_term: p.plan_term_premium_term,
    plan_number: p.plan_number,
    policy_term: p.policy_term,
    premium_paying_term: p.premium_paying_term,
    sum_assured: p.sum_assured,
    premium_amount: p.premium_amount,
    payment_mode: p.payment_mode,
    first_unpaid_premium: p.first_unpaid_premium,
    date_of_commencement: p.date_of_commencement,
    next_due_date: dueDateFromFup(p.first_unpaid_premium, p.date_of_commencement),
    due_list_month: p.due_list_month,
    due_list_installments: p.due_list_installments,
    due_list_total_premium: p.due_list_total_premium,
    due_list_flag: p.due_list_flag,
    maturity_date: p.maturity_date,
    no_premium_due: p.policy_status === "No premium due",
  }));

  return (
    <>
      <div className="mb-5 flex items-start justify-between gap-3">
        <div>
          <p className="text-sm text-muted-foreground">Welcome</p>
          <h1 className="text-xl font-semibold tracking-tight md:text-2xl">{customer?.full_name}</h1>
        </div>
        <form action={portalLogoutAction}>
          <Button variant="outline" size="sm" type="submit">
            <LogOut /> Log out
          </Button>
        </form>
      </div>
      <PolicyViewer policies={data} />
    </>
  );
}
