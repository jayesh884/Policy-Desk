import { NextResponse } from "next/server";
import { getCustomerSession } from "@/lib/auth/customer-session";
import { createServiceClient } from "@/lib/supabase/service";
import { customerPdf } from "@/lib/services/pdf-export";
import { writeCustomerAudit } from "@/lib/services/audit";
import type { SharePolicy } from "@/lib/services/share-text";
import { getPortalLang } from "@/lib/i18n/server";
import { VALUE_POLICY_COLS, customerValues, entriesByPolicy, type ValuePolicyFields } from "@/lib/policy-values";
import { loadValueEntries } from "@/lib/services/policy-values-data";

/** The signed-in customer's own policy statement as a PDF (same design as the agent export). */
export async function GET(req: Request) {
  const session = await getCustomerSession();
  if (!session) return NextResponse.redirect(new URL("/portal", req.url));

  const svc = createServiceClient();
  const [{ data: c }, { data: policies }] = await Promise.all([
    svc.from("customers").select("full_name, date_of_birth, mobile_number, email, address").eq("id", session.customerId).single(),
    svc
      .from("policies")
      .select(`id, policy_number, policyholder_name, plan_term_premium_term, plan_number, premium_paying_term, sum_assured, premium_amount, payment_mode, date_of_commencement, first_unpaid_premium, maturity_date, policy_status, manual_status, nominee_name, nominee_relation, ${VALUE_POLICY_COLS}`)
      .eq("customer_id", session.customerId)
      .order("date_of_commencement", { ascending: true }),
  ]);
  if (!c) return new NextResponse("Not found", { status: 404 });

  // In the language the customer picked on the portal.
  const { lang } = await getPortalLang();
  const rows = (policies ?? []) as unknown as (SharePolicy & ValuePolicyFields & { id: string })[];
  const byPolicy = entriesByPolicy(await loadValueEntries(svc, rows.map((p) => p.id)));
  const pdf = customerPdf(c, rows.map((p) => ({ ...p, values: customerValues(p, byPolicy.get(p.id) ?? []) })), lang);
  await writeCustomerAudit(session.customerId, "portal.statement_downloaded", {});
  const name = c.full_name.replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "policy-statement";
  return new NextResponse(Buffer.from(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${name}-policy-statement.pdf"`,
      "Cache-Control": "no-store, private",
    },
  });
}
