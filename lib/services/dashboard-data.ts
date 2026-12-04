import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { addMonths, currentMonthIso, formatDate } from "@/lib/utils/format";
import { STATUS_COLUMNS } from "@/lib/services/policy-filters";
import { policyStatus, todayIst, type StatusPolicy } from "@/lib/utils/policy-status";
import { loadBenefits } from "@/lib/services/benefits";
import { rangeStats, type DashboardStats, type DateRange } from "@/lib/services/dashboard-range";
import { dueDateFromFup } from "@/lib/utils/normalize";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyClient = SupabaseClient<any, any, any>;

/**
 * Everything the dashboard shows, for "now" or a date range. The page shows the first few
 * rows of each list; the Excel export (`full`) gets the complete lists.
 */
export async function loadDashboard(supabase: AnyClient, range: DateRange | null, full = false) {
  const month = currentMonthIso();
  const today = todayIst();
  const rangeEnd = range ? new Date(Date.parse(`${range.to}T00:00:00Z`) + 86400000).toISOString().slice(0, 10) : null;
  const periodLabel = range ? `${formatDate(range.from)} – ${formatDate(range.to)}` : null;
  const n = (page: number, all: number) => (full ? all : page);

  const [statsRes, duesRes, importsRes, historyRes, customersRes, requestsRes, birthdaysRes] = await Promise.all([
    supabase.rpc("dashboard_stats"),
    supabase
      .from("policies")
      .select("id, policy_number, policyholder_name, first_unpaid_premium, payment_mode, premium_amount, date_of_commencement, customers(mobile_number)")
      .gte("first_unpaid_premium", range ? `${range.from.slice(0, 7)}-01` : month)
      .lte("first_unpaid_premium", range ? `${range.to.slice(0, 7)}-01` : addMonths(month, 1))
      .or(`maturity_date.is.null,maturity_date.gt.${today}`)
      .is("manual_status", null)
      .eq("premiums_complete", false)
      .order("first_unpaid_premium", { ascending: true })
      .limit(range || full ? 1000 : 8),
    supabase
      .from("import_batches")
      .select("id, import_type, original_filename, status, uploaded_at, total_records, reporting_period")
      .gte("uploaded_at", range?.from ?? "1900-01-01")
      .lt("uploaded_at", rangeEnd ?? "2999-01-01")
      .order("uploaded_at", { ascending: false })
      .limit(n(5, 500)),
    supabase
      .from("policy_update_history")
      .select("id, previous_value, new_value, updated_at, update_reason, policy_id, policies(policy_number, policyholder_name)")
      .eq("field_name", "policy.first_unpaid_premium")
      .gte("updated_at", range?.from ?? (full ? new Date(Date.now() - 30 * 86400000).toISOString() : "1900-01-01"))
      .lt("updated_at", rangeEnd ?? "2999-01-01")
      .order("updated_at", { ascending: false })
      .limit(n(6, 1000)),
    supabase.from("customers").select("id, full_name, mobile_number, updated_at").order("updated_at", { ascending: false }).limit(n(5, 50)),
    supabase
      .from("fup_update_requests")
      .select("id, status, from_fup, to_fup, created_at, payment_date, policies(id, policy_number, first_unpaid_premium), customers(id, full_name)")
      .in("status", ["APPLIED", "PENDING"])
      .gte("created_at", range?.from ?? new Date(Date.now() - 30 * 86400000).toISOString())
      .lt("created_at", rangeEnd ?? "2999-01-01")
      .order("created_at", { ascending: false })
      .limit(n(8, 500)),
    supabase.rpc("upcoming_birthdays", { p_days: 30 }),
  ]);

  // With a period: only premiums whose due date (F.U.P. month + D.O.C. day) falls inside it.
  const dues = (duesRes.data ?? []).filter((p) => {
    if (!range) return true;
    const d = dueDateFromFup(p.first_unpaid_premium, p.date_of_commencement);
    return !!d && d >= range.from && d <= range.to;
  });
  const dueList = full ? dues : dues.slice(0, 8);

  const ranged = range ? await rangeStats(supabase, range) : null;

  // LIC-rule status of every policy (computed, not stored).
  const statusCounts: Record<string, number> = ranged ? ranged.statusCounts : {};
  for (let from = 0; !ranged; from += 1000) {
    const { data: page } = await supabase.from("policies").select(STATUS_COLUMNS).range(from, from + 999);
    for (const p of (page ?? []) as unknown as StatusPolicy[]) {
      const code = policyStatus(p).code;
      statusCounts[code] = (statusCounts[code] ?? 0) + 1;
    }
    if (!page || page.length < 1000) break;
  }
  const attention = (statusCounts.GRACE ?? 0) + (statusCounts.LAPSED ?? 0) + (statusCounts.PAID_UP ?? 0);

  const yearAhead = `${Number(today.slice(0, 4)) + 1}${today.slice(4)}`;
  const benefits = await loadBenefits(supabase, { from: range?.from ?? today, to: range?.to ?? yearAhead, kinds: ["sb", "maturity"] });

  return {
    month,
    today,
    range,
    periodLabel,
    stats: (ranged ? ranged.stats : statsRes.data ?? null) as DashboardStats | null,
    statsError: statsRes.error,
    commissionTotal: ranged?.commissionTotal ?? null,
    statusCounts,
    attention,
    dueList,
    imports: importsRes.data ?? [],
    history: historyRes.data ?? [],
    customers: customersRes.data ?? [],
    selfUpdates: requestsRes.data ?? [],
    birthdays: birthdaysRes.data ?? [],
    benefitWhen: periodLabel ? `in ${periodLabel}` : "in the next 12 months",
    upcomingSb: benefits.filter((b) => b.kind === "sb"),
    upcomingMat: benefits.filter((b) => b.kind === "maturity"),
  };
}
