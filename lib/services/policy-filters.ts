import { addMonths, currentMonthIso, formatMonth } from "@/lib/utils/format";
import { PAYMENT_MODES } from "@/lib/utils/normalize";
import { sanitizeSearch } from "@/lib/utils/search";
import { policyStatus, type PolicyStatusCode, type StatusPolicy } from "@/lib/utils/policy-status";

/** Query-string filters shared by the Policy Master page and its Excel/PDF export. */
export interface PolicyFilters {
  q?: string;
  mode?: string;
  fup?: string;
  agency?: string;
  linked?: string;
  sort?: string;
  status?: string;
}

/** LIC-rule status filter. Status is computed (not stored), so it is applied after fetching. */
export const STATUS_FILTER: Record<string, { label: string; codes: PolicyStatusCode[] }> = {
  attention: { label: "Needs follow-up (grace + lapsed + paid-up)", codes: ["GRACE", "LAPSED", "PAID_UP"] },
  INFORCE: { label: "In force", codes: ["INFORCE"] },
  GRACE: { label: "Grace period", codes: ["GRACE"] },
  LAPSED: { label: "Lapsed (can revive)", codes: ["LAPSED"] },
  PAID_UP: { label: "Paid-up (can revive)", codes: ["PAID_UP"] },
  CLOSED: { label: "Closed (5+ years)", codes: ["CLOSED"] },
  FULLY_PAID: { label: "Fully paid", codes: ["FULLY_PAID"] },
  MATURED: { label: "Matured", codes: ["MATURED"] },
  UNKNOWN: { label: "Status unknown", codes: ["UNKNOWN"] },
};

/** Columns policyStatus() needs; add them to any select that is filtered by status. */
export const STATUS_COLUMNS = "first_unpaid_premium, payment_mode, date_of_commencement, premium_paying_term, maturity_date, policy_status, plan_number, plan_term_premium_term";

export function matchesStatus(p: StatusPolicy, status?: string): boolean {
  const f = status ? STATUS_FILTER[status] : undefined;
  return !f || f.codes.includes(policyStatus(p).code);
}

export const POLICY_SORTS: Record<string, { column: string; ascending: boolean; label: string }> = {
  name: { column: "policyholder_name", ascending: true, label: "name" },
  fup: { column: "first_unpaid_premium", ascending: true, label: "F.U.P." },
  number: { column: "policy_number", ascending: true, label: "policy no." },
  doc: { column: "date_of_commencement", ascending: false, label: "newest D.O.C." },
  premium: { column: "premium_amount", ascending: false, label: "premium" },
};

export const FUP_FILTER_LABEL: Record<string, string> = {
  overdue: "Overdue",
  this: "Due this month",
  next: "Due next month",
  later: "Later",
  none: "No F.U.P.",
};

// The Supabase builder is generic over the selected columns; filters only need these methods.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Builder = any;

export function applyPolicyFilters<Q>(query: Q, f: PolicyFilters): Q {
  const month = currentMonthIso();
  const q = sanitizeSearch(f.q);
  const sort = POLICY_SORTS[f.sort ?? "name"] ?? POLICY_SORTS.name;
  let b: Builder = (query as Builder).order(sort.column, { ascending: sort.ascending, nullsFirst: false }).order("policy_number");
  if (q) b = /^\d+$/.test(q) ? b.ilike("policy_number", `%${q}%`) : b.ilike("policyholder_name", `%${q}%`);
  if (f.mode && (PAYMENT_MODES as string[]).includes(f.mode)) b = b.eq("payment_mode", f.mode);
  if (f.agency && /^[0-9A-Z]{4,12}$/.test(f.agency)) b = b.eq("agency_code", f.agency);
  if (f.linked === "no") b = b.is("customer_id", null);
  if (f.fup === "overdue") b = b.lt("first_unpaid_premium", month);
  if (f.fup === "this") b = b.eq("first_unpaid_premium", month);
  if (f.fup === "next") b = b.eq("first_unpaid_premium", addMonths(month, 1));
  if (f.fup === "later") b = b.gt("first_unpaid_premium", addMonths(month, 1));
  if (f.fup === "none") b = b.is("first_unpaid_premium", null);
  return b as Q;
}

/** Human-readable summary of active filters, e.g. for export titles. */
export function describePolicyFilters(f: PolicyFilters): string {
  const parts: string[] = [];
  const q = sanitizeSearch(f.q);
  if (q) parts.push(`search “${q}”`);
  if (f.mode && (PAYMENT_MODES as string[]).includes(f.mode)) parts.push(`mode ${f.mode}`);
  if (f.fup && FUP_FILTER_LABEL[f.fup]) parts.push(f.fup === "this" ? `F.U.P. ${formatMonth(currentMonthIso())}` : FUP_FILTER_LABEL[f.fup].toLowerCase());
  if (f.agency) parts.push(`agency ${f.agency}`);
  if (f.linked === "no") parts.push("not linked to a customer");
  if (f.status && STATUS_FILTER[f.status]) parts.push(`status: ${STATUS_FILTER[f.status].label.toLowerCase()}`);
  return parts.length ? parts.join(" · ") : "All policies";
}

export function pickPolicyFilters(sp: Record<string, string | undefined>): PolicyFilters {
  return { q: sp.q, mode: sp.mode, fup: sp.fup, agency: sp.agency, linked: sp.linked, sort: sp.sort, status: sp.status };
}
