import { redirect } from "next/navigation";
import { FileDown } from "lucide-react";
import { getCustomerSession } from "@/lib/auth/customer-session";
import { createServiceClient } from "@/lib/supabase/service";
import { getPortalLang } from "@/lib/i18n/server";
import { formatDate } from "@/lib/utils/format";
import { PolicyViewer, type PortalPolicy, type TimelineEntry } from "./policy-viewer";
import { dueDateFromFup } from "@/lib/utils/normalize";

export const metadata = { title: "My policies" };

function sourceOf(reason: string): TimelineEntry["kind"] {
  if (reason.startsWith("Premium Due List import")) return "dueList";
  if (reason.startsWith("Customer-reported payment confirmed")) return "customer";
  if (reason.startsWith("Excel Master import")) return "master";
  if (reason.startsWith("Manual correction")) return "correction";
  return "agent";
}

export default async function PortalPoliciesPage() {
  const session = await getCustomerSession();
  if (!session) redirect("/portal");
  const { lang, t } = await getPortalLang();

  // Service-role reads, strictly scoped to the verified customer's id.
  const svc = createServiceClient();
  const [{ data: customer }, { data: policies }, { data: requests }] = await Promise.all([
    svc.from("customers").select("full_name, date_of_birth, mobile_number").eq("id", session.customerId).single(),
    svc
      .from("policies")
      .select(
        "id, policy_number, policyholder_name, plan_term_premium_term, plan_number, policy_term, premium_paying_term, sum_assured, premium_amount, payment_mode, first_unpaid_premium, date_of_commencement, due_list_month, due_list_installments, due_list_total_premium, due_list_flag, maturity_date, policy_status",
      )
      .eq("customer_id", session.customerId)
      .order("date_of_commencement", { ascending: true }),
    svc
      .from("fup_update_requests")
      .select("policy_id, from_fup, to_fup, status, decision_note, created_at, decided_at")
      .eq("customer_id", session.customerId)
      .order("created_at", { ascending: false })
      .limit(50),
  ]);

  const ids = (policies ?? []).map((p) => p.id);
  const { data: history } = ids.length
    ? await svc
        .from("policy_update_history")
        .select("policy_id, previous_value, new_value, updated_at, update_reason")
        .in("policy_id", ids)
        .eq("field_name", "policy.first_unpaid_premium")
        .order("updated_at", { ascending: false })
        .limit(100)
    : { data: [] };

  const data: PortalPolicy[] = (policies ?? []).map((p) => {
    const reqs = (requests ?? []).filter((r) => r.policy_id === p.id);
    const pending = reqs.find((r) => r.status === "PENDING") ?? null;
    const latest = reqs[0];
    const timeline: TimelineEntry[] = [
      ...(history ?? [])
        .filter((h) => h.policy_id === p.id)
        .map((h) => ({ at: h.updated_at as string, kind: sourceOf(h.update_reason as string), from: h.previous_value, to: h.new_value })),
      ...reqs
        .filter((r) => r.status === "REJECTED")
        .map((r) => ({ at: (r.decided_at ?? r.created_at) as string, kind: "rejected" as const, from: r.from_fup, to: r.to_fup, note: r.decision_note })),
    ]
      .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
      .slice(0, 8);
    return {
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
      pending: pending ? { created_at: pending.created_at as string, to_fup: pending.to_fup as string } : null,
      lastRejected: latest && latest.status === "REJECTED" ? { reason: (latest.decision_note as string | null) ?? "" } : null,
      timeline,
    };
  });

  return (
    <>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm text-slate-500">{t.welcome}</p>
          <h1 className="truncate text-xl font-bold tracking-tight text-slate-900 md:text-2xl">{customer?.full_name}</h1>
          <p className="mt-0.5 text-xs text-slate-500">
            {t.dob}: {formatDate(customer?.date_of_birth)}
            {customer?.mobile_number ? ` · ${t.mobile}: ${customer.mobile_number}` : ""}
          </p>
        </div>
        {data.length > 0 && (
          <a
            href="/portal/statement"
            download
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-slate-900 px-4 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-indigo-600"
          >
            <FileDown className="h-4 w-4" /> {t.downloadPdf}
          </a>
        )}
      </div>
      <PolicyViewer policies={data} lang={lang} />
    </>
  );
}
