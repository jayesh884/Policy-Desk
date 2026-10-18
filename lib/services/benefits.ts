import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyClient = SupabaseClient<any, any, any>;

/** Upcoming survival-benefit installments and maturities, merged into one dated list. */
export interface BenefitRow {
  kind: "sb" | "maturity";
  date: string;
  amount: number | null;
  installment_no: number | null;
  policy_id: string;
  policy_number: string;
  policyholder_name: string;
  plan_term_premium_term: string | null;
  plan_number: string | null;
  customer_id: string | null;
  customer_name: string | null;
  mobile: string | null;
}

type Pol = {
  id: string;
  policy_number: string;
  policyholder_name: string;
  plan_term_premium_term: string | null;
  plan_number: string | null;
  maturity_date?: string | null;
  maturity_amount?: number | null;
  manual_status?: string | null;
  customers: { id: string; full_name: string; mobile_number: string | null } | null;
};

// Surrendered / death claim / closed policies (marked by the agent) pay no further benefits here.
const POLICY_COLS = "id, policy_number, policyholder_name, plan_term_premium_term, plan_number, manual_status, customers(id, full_name, mobile_number)";

function fromPolicy(p: Pol) {
  return {
    policy_id: p.id,
    policy_number: p.policy_number,
    policyholder_name: p.policyholder_name,
    plan_term_premium_term: p.plan_term_premium_term,
    plan_number: p.plan_number,
    customer_id: p.customers?.id ?? null,
    customer_name: p.customers?.full_name ?? null,
    mobile: p.customers?.mobile_number ?? null,
  };
}

export async function loadBenefits(
  supabase: AnyClient,
  opts: { from: string; to: string; kinds: ("sb" | "maturity")[] },
): Promise<BenefitRow[]> {
  const out: BenefitRow[] = [];
  if (opts.kinds.includes("sb")) {
    for (let start = 0; ; start += 1000) {
      const { data } = await supabase
        .from("survival_benefits")
        .select(`installment_no, due_date, amount, policies(${POLICY_COLS})`)
        .gte("due_date", opts.from)
        .lte("due_date", opts.to)
        .order("due_date")
        .range(start, start + 999);
      for (const r of data ?? []) {
        const p = r.policies as unknown as Pol | null;
        if (!p || p.manual_status) continue;
        out.push({ kind: "sb", date: r.due_date as string, amount: Number(r.amount), installment_no: r.installment_no as number, ...fromPolicy(p) });
      }
      if (!data || data.length < 1000) break;
    }
  }
  if (opts.kinds.includes("maturity")) {
    for (let start = 0; ; start += 1000) {
      const { data } = await supabase
        .from("policies")
        .select(`${POLICY_COLS}, maturity_date, maturity_amount`)
        .gte("maturity_date", opts.from)
        .lte("maturity_date", opts.to)
        .is("manual_status", null)
        .order("maturity_date")
        .range(start, start + 999);
      for (const p of (data ?? []) as unknown as Pol[]) {
        const amt = p.maturity_amount === null || p.maturity_amount === undefined ? null : Number(p.maturity_amount);
        out.push({ kind: "maturity", date: p.maturity_date!, amount: amt && amt > 0 ? amt : null, installment_no: null, ...fromPolicy(p) });
      }
      if (!data || data.length < 1000) break;
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.policyholder_name.localeCompare(b.policyholder_name));
}

/** Period filter shared by the Benefits page and its Excel export. */
export const BENEFIT_PERIODS: Record<string, { label: string; back: number; ahead: number }> = {
  "365": { label: "Next 12 months", back: 0, ahead: 365 },
  "30": { label: "Next 30 days", back: 0, ahead: 30 },
  "90": { label: "Next 3 months", back: 0, ahead: 90 },
  "180": { label: "Next 6 months", back: 0, ahead: 180 },
  "1825": { label: "Next 5 years", back: 0, ahead: 1825 },
  past90: { label: "Received in the last 3 months", back: 90, ahead: -1 },
  past365: { label: "Received in the last 12 months", back: 365, ahead: -1 },
  all: { label: "All dates (past + future)", back: 365 * 100, ahead: 365 * 100 },
};

function shiftDays(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Stable id of one benefit row (used for ticking rows). */
export const benefitKey = (r: Pick<BenefitRow, "kind" | "policy_id" | "installment_no">) => `${r.kind}:${r.policy_id}:${r.installment_no ?? "m"}`;

/** Benefits matching the page filters (?type=&period=&q=). */
export async function loadBenefitList(supabase: AnyClient, sp: { type?: string; period?: string; q?: string }, today: string) {
  const periodKey = BENEFIT_PERIODS[sp.period ?? ""] ? sp.period! : "365";
  const period = BENEFIT_PERIODS[periodKey];
  const kinds: ("sb" | "maturity")[] = sp.type === "sb" ? ["sb"] : sp.type === "maturity" ? ["maturity"] : ["sb", "maturity"];
  const q = (sp.q ?? "").trim().toLowerCase().slice(0, 80);
  const all = await loadBenefits(supabase, { from: shiftDays(today, -period.back), to: shiftDays(today, period.ahead), kinds });
  const rows = q
    ? all.filter((r) => r.policy_number.includes(q) || r.policyholder_name.toLowerCase().includes(q) || (r.customer_name ?? "").toLowerCase().includes(q))
    : all;
  const label = [kinds.length === 2 ? "Survival benefits + maturities" : kinds[0] === "sb" ? "Survival benefits" : "Maturities", period.label, q ? `search “${q}”` : ""]
    .filter(Boolean)
    .join(" · ");
  return { rows, periodKey, label };
}

/** Exactly the ticked rows (keys from benefitKey), whatever the current filters. */
export async function loadBenefitsByKeys(supabase: AnyClient, keys: string[]): Promise<BenefitRow[]> {
  const want = new Set(keys);
  const ids = [...new Set(keys.map((k) => k.split(":")[1]).filter((id) => /^[0-9a-f-]{36}$/.test(id ?? "")))];
  const out: BenefitRow[] = [];
  for (let i = 0; i < ids.length; i += 150) {
    const part = ids.slice(i, i + 150);
    const [{ data: sb }, { data: mat }] = await Promise.all([
      supabase.from("survival_benefits").select(`installment_no, due_date, amount, policies(${POLICY_COLS})`).in("policy_id", part),
      supabase.from("policies").select(`${POLICY_COLS}, maturity_date, maturity_amount`).in("id", part).not("maturity_date", "is", null),
    ]);
    for (const r of sb ?? []) {
      const p = r.policies as unknown as Pol | null;
      if (!p) continue;
      out.push({ kind: "sb", date: r.due_date as string, amount: Number(r.amount), installment_no: r.installment_no as number, ...fromPolicy(p) });
    }
    for (const p of (mat ?? []) as unknown as Pol[]) {
      const amt = p.maturity_amount === null || p.maturity_amount === undefined ? null : Number(p.maturity_amount);
      out.push({ kind: "maturity", date: p.maturity_date!, amount: amt && amt > 0 ? amt : null, installment_no: null, ...fromPolicy(p) });
    }
  }
  return out.filter((r) => want.has(benefitKey(r))).sort((a, b) => a.date.localeCompare(b.date) || a.policyholder_name.localeCompare(b.policyholder_name));
}
