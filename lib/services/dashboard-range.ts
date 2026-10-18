import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { STATUS_COLUMNS } from "@/lib/services/policy-filters";
import { dueDateFromFup } from "@/lib/utils/normalize";
import { policyStatus, todayIst, type StatusPolicy } from "@/lib/utils/policy-status";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyClient = SupabaseClient<any, any, any>;

/** Same shape as the dashboard_stats() RPC, so charts and cards render unchanged. */
export interface DashboardStats {
  total_customers: number;
  total_policies: number;
  unlinked_policies: number;
  overdue_policies: number;
  due_this_month: number;
  due_next_month: number;
  fup_updates_30d: number;
  imports_awaiting: number;
  unmatched_staged: number;
  annualized_premium: number;
  mode_breakdown: { mode: string; count: number }[];
  fup_by_month: { month: string; count: number }[];
  commission_by_month: { month: string; premium: number; commission: number }[];
}

export interface DateRange {
  from: string; // YYYY-MM-DD
  to: string;
}

const ISO = /^\d{4}-\d{2}-\d{2}$/;

/** ?from=&to= → range (a single side means that one day). Null when no valid dates. */
export function parseRange(sp: { from?: string; to?: string }): DateRange | null {
  const from = sp.from && ISO.test(sp.from) ? sp.from : null;
  const to = sp.to && ISO.test(sp.to) ? sp.to : null;
  if (!from && !to) return null;
  const a = from ?? to!;
  const b = to ?? from!;
  return a <= b ? { from: a, to: b } : { from: b, to: a };
}

const PER_YEAR: Record<string, number> = { Monthly: 12, SSS: 12, Quarterly: 4, "Half-Yearly": 2, Yearly: 1 };
const monthOf = (iso: string) => `${iso.slice(0, 7)}-01`;
const nextDay = (iso: string) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
};

type Pol = StatusPolicy & { id: string; customer_id: string | null; premium_amount: number | null };

/**
 * Dashboard numbers for a date range:
 *  - customers / policies / annualised premium / modes / statuses: policies that started (D.O.C.) in the range;
 *  - due: premiums whose due date falls in the range (matured policies excluded);
 *  - F.U.P. updates, imports, commission: activity inside the range.
 */
export async function rangeStats(supabase: AnyClient, r: DateRange) {
  const all: Pol[] = [];
  for (let start = 0; ; start += 1000) {
    const { data } = await supabase.from("policies").select(`id, customer_id, premium_amount, ${STATUS_COLUMNS}`).range(start, start + 999);
    all.push(...((data ?? []) as unknown as Pol[]));
    if (!data || data.length < 1000) break;
  }
  const today = todayIst();
  const started = all.filter((p) => p.date_of_commencement && p.date_of_commencement >= r.from && p.date_of_commencement <= r.to);

  const statusCounts: Record<string, number> = {};
  for (const p of started) {
    const code = policyStatus(p).code;
    statusCounts[code] = (statusCounts[code] ?? 0) + 1;
  }
  const modes = new Map<string, number>();
  for (const p of started) modes.set(p.payment_mode ?? "Not set", (modes.get(p.payment_mode ?? "Not set") ?? 0) + 1);

  const live = all.filter((p) => p.first_unpaid_premium && !p.manual_status && !(p.maturity_date && p.maturity_date <= today));
  const dueDates = live.map((p) => dueDateFromFup(p.first_unpaid_premium, p.date_of_commencement)).filter((d): d is string => !!d);
  const dueInRange = dueDates.filter((d) => d >= r.from && d <= r.to).length;
  const overdueBefore = dueDates.filter((d) => d < r.from && d < today).length;

  // F.U.P. chart: each month of the range (max 36).
  const months: string[] = [];
  for (let m = monthOf(r.from); m <= monthOf(r.to) && months.length < 36; ) {
    months.push(m.slice(0, 7));
    const y = Number(m.slice(0, 4));
    const mo = Number(m.slice(5, 7));
    m = mo === 12 ? `${y + 1}-01-01` : `${y}-${String(mo + 1).padStart(2, "0")}-01`;
  }
  const fupCount = new Map<string, number>();
  for (const p of live) fupCount.set(p.first_unpaid_premium!.slice(0, 7), (fupCount.get(p.first_unpaid_premium!.slice(0, 7)) ?? 0) + 1);

  const end = nextDay(r.to);
  const [{ count: fupUpdates }, { count: imports }, { data: comm }] = await Promise.all([
    supabase
      .from("policy_update_history")
      .select("id", { count: "exact", head: true })
      .eq("field_name", "policy.first_unpaid_premium")
      .gte("updated_at", r.from)
      .lt("updated_at", end),
    supabase.from("import_batches").select("id", { count: "exact", head: true }).gte("uploaded_at", r.from).lt("uploaded_at", end),
    supabase.from("commission_entries").select("reporting_period, premium, commission").gte("reporting_period", monthOf(r.from)).lte("reporting_period", r.to).limit(5000),
  ]);
  const commByMonth = new Map<string, { premium: number; commission: number }>();
  for (const c of comm ?? []) {
    const k = String(c.reporting_period).slice(0, 7);
    const cur = commByMonth.get(k) ?? { premium: 0, commission: 0 };
    cur.premium += Number(c.premium ?? 0);
    cur.commission += Number(c.commission ?? 0);
    commByMonth.set(k, cur);
  }

  const stats: DashboardStats = {
    total_customers: new Set(started.map((p) => p.customer_id).filter(Boolean)).size,
    total_policies: started.length,
    unlinked_policies: started.filter((p) => !p.customer_id).length,
    overdue_policies: overdueBefore,
    due_this_month: dueInRange,
    due_next_month: overdueBefore,
    fup_updates_30d: fupUpdates ?? 0,
    imports_awaiting: imports ?? 0,
    unmatched_staged: 0,
    annualized_premium: started.reduce((a, p) => a + Number(p.premium_amount ?? 0) * (PER_YEAR[p.payment_mode ?? ""] ?? 0), 0),
    mode_breakdown: [...modes.entries()].map(([mode, count]) => ({ mode, count })).sort((a, b) => b.count - a.count),
    fup_by_month: months.map((month) => ({ month, count: fupCount.get(month) ?? 0 })),
    commission_by_month: [...commByMonth.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([month, v]) => ({ month, ...v })),
  };
  const commissionTotal = [...commByMonth.values()].reduce((a, v) => a + v.commission, 0);
  return { stats, statusCounts, commissionTotal };
}
