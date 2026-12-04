import Image from "next/image";
import { redirect } from "next/navigation";
import { FileDown } from "lucide-react";
import { getCustomerSession } from "@/lib/auth/customer-session";
import { createServiceClient } from "@/lib/supabase/service";
import { getPortalLang } from "@/lib/i18n/server";
import { formatDate } from "@/lib/utils/format";
import { PolicyViewer, type PortalPolicy, type TimelineEntry } from "./policy-viewer";
import { ContactCard } from "@/components/portal/contact-card";
import { planName } from "@/lib/lic-plans";
import { policyStatus } from "@/lib/utils/policy-status";
import { dueDateFromFup } from "@/lib/utils/normalize";
import { VALUE_POLICY_COLS, customerValues, entriesByPolicy } from "@/lib/policy-values";
import { loadValueEntries } from "@/lib/services/policy-values-data";

export const metadata = { title: "My policies" };

function sourceOf(reason: string): TimelineEntry["kind"] {
  if (reason.startsWith("Premium Due List import")) return "dueList";
  if (reason.startsWith("Commission Bill import")) return "commission";
  if (reason.startsWith("Customer-reported payment confirmed") || reason.startsWith("Customer marked premium paid")) return "customer";
  if (reason.startsWith("F.U.P. moved back")) return "correction";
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
    svc.from("customers").select("full_name, date_of_birth, mobile_number, email, address").eq("id", session.customerId).single(),
    svc
      .from("policies")
      .select(
        `id, policy_number, policyholder_name, plan_term_premium_term, plan_number, policy_term, premium_paying_term, sum_assured, premium_amount, payment_mode, first_unpaid_premium, date_of_commencement, due_list_month, due_list_installments, due_list_total_premium, due_list_flag, maturity_date, policy_status, manual_status, nominee_name, nominee_relation, nominee_age, ${VALUE_POLICY_COLS}`,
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
  const { data: sbAll } = ids.length
    ? await svc.from("survival_benefits").select("policy_id, due_date, amount").in("policy_id", ids).order("due_date")
    : { data: [] };
  // Only the values the agent switched on for this customer (agent notes are never sent).
  const valuesBy = entriesByPolicy(await loadValueEntries(svc, ids));
  const todayStr = new Date().toISOString().slice(0, 10);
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
      plan_name: planName(p),
      nominee: p.nominee_name ? [p.nominee_name, p.nominee_relation, p.nominee_age ? `${p.nominee_age}` : null].filter(Boolean).join(" · ") : null,
      sb: (() => {
        const list = (sbAll ?? []).filter((s) => s.policy_id === p.id);
        if (!list.length) return null;
        const next = list.find((s) => s.due_date >= todayStr) ?? null;
        return { count: list.length, total: list.reduce((a, s) => a + Number(s.amount), 0), next: next ? { date: next.due_date as string, amount: Number(next.amount) } : null };
      })(),
      values: customerValues(p, valuesBy.get(p.id) ?? []),
      lic_status: policyStatus(p),
      pending: pending ? { created_at: pending.created_at as string, to_fup: pending.to_fup as string } : null,
      lastRejected:
        latest && (latest.status === "REJECTED" || latest.status === "REVERTED")
          ? { reason: (latest.decision_note as string | null) ?? "", kind: latest.status === "REVERTED" ? ("reverted" as const) : ("rejected" as const) }
          : null,
      timeline,
    };
  });

  return (
    <div className="mx-auto max-w-3xl">
      <section className="relative mb-5 overflow-hidden rounded-2xl border border-neutral-200 bg-white p-5 shadow-[0_1px_2px_rgb(0_0_0/0.03)] sm:p-6">
        <div className="relative flex items-center gap-4">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-indigo-600">{t.welcome} 👋</p>
            <h1 className="mt-0.5 break-words text-xl font-semibold tracking-tight text-slate-900 md:text-2xl">{customer?.full_name}</h1>
            <p className="mt-1 text-sm text-slate-500">{t.welcomeNote}</p>
            <p className="mt-3 flex flex-wrap gap-1.5 text-xs">
              <span className="rounded-full bg-white/90 px-2.5 py-1 font-medium text-slate-600 ring-1 ring-slate-200/80">
                {t.dob}: <span className="tabular text-slate-900">{formatDate(customer?.date_of_birth)}</span>
              </span>
            </p>
            {data.length > 0 && (
              <a
                href="/portal/statement"
                download
                className="mt-4 inline-flex h-10 items-center gap-2 rounded-xl bg-slate-900 px-4 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-indigo-600"
              >
                <FileDown className="h-4 w-4" /> {t.downloadPdf}
              </a>
            )}
          </div>
          <Image
            src="/illustrations/policy-status.webp"
            alt=""
            width={1400}
            height={933}
            priority
            sizes="(min-width: 640px) 240px, 128px"
            className="h-auto w-28 shrink-0 rounded-2xl bg-white p-1.5 shadow-sm ring-1 ring-slate-100 min-[400px]:w-32 sm:w-56"
          />
        </div>
      </section>
      <ContactCard lang={lang} mobile={customer?.mobile_number ?? null} email={customer?.email ?? null} address={customer?.address ?? null} />
      <PolicyViewer policies={data} lang={lang} />
    </div>
  );
}
