import { addMonths, currentMonthIso, formatDate, formatMonth } from "@/lib/utils/format";
import { dueDateFromFup, PAYMENT_MODES } from "@/lib/utils/normalize";
import { sanitizeSearch } from "@/lib/utils/search";
import { MANUAL_STATUSES, policyStatus, type PolicyStatusCode, type StatusPolicy } from "@/lib/utils/policy-status";

/** Query-string filters shared by the Policy Master page and its Excel/PDF export. */
export interface PolicyFilters {
  q?: string;
  mode?: string;
  fup?: string;
  agency?: string;
  linked?: string;
  sort?: string;
  status?: string;
  /** Date range: which date ("due" = next due date, "doc", "maturity") and from/to (YYYY-MM-DD). */
  date?: string;
  from?: string;
  to?: string;
}

export const DATE_FIELDS: Record<string, string> = { due: "Next due date", doc: "D.O.C.", maturity: "Maturity date" };
const ISO = /^\d{4}-\d{2}-\d{2}$/;
function dateRange(f: PolicyFilters) {
  const from = f.from && ISO.test(f.from) ? f.from : undefined;
  const to = f.to && ISO.test(f.to) ? f.to : undefined;
  if (!from && !to) return null;
  return { field: f.date && DATE_FIELDS[f.date] ? f.date : "due", from, to };
}

/** LIC-rule status filter. Status is computed (not stored), so it is applied after fetching. */
export const STATUS_FILTER: Record<string, { label: string; codes: PolicyStatusCode[] }> = {
  attention: { label: "Needs follow-up (grace + lapsed + paid-up)", codes: ["GRACE", "LAPSED", "PAID_UP"] },
  marked: { label: "Marked: surrender / FP / death / closed", codes: ["SURRENDERED", "FP_CHEQUE_DISHONOUR", "DEATH_CLAIM", "MARKED_CLOSED"] },
  SURRENDERED: { label: "Surrendered", codes: ["SURRENDERED"] },
  FP_CHEQUE_DISHONOUR: { label: "FP cheque dishonour", codes: ["FP_CHEQUE_DISHONOUR"] },
  DEATH_CLAIM: { label: "Death claim", codes: ["DEATH_CLAIM"] },
  MARKED_CLOSED: { label: "Closed (marked)", codes: ["MARKED_CLOSED"] },
  INFORCE: { label: "In force", codes: ["INFORCE"] },
  GRACE: { label: "Grace period", codes: ["GRACE"] },
  LAPSED: { label: "Lapsed (can revive)", codes: ["LAPSED"] },
  PAID_UP: { label: "Paid-up (can revive)", codes: ["PAID_UP"] },
  CLOSED: { label: "Closed (5+ years unpaid)", codes: ["CLOSED"] },
  FULLY_PAID: { label: "Fully paid", codes: ["FULLY_PAID"] },
  MATURED: { label: "Matured", codes: ["MATURED"] },
  UNKNOWN: { label: "Status unknown", codes: ["UNKNOWN"] },
};

/** Columns policyStatus() needs; add them to any select that is filtered by status. */
export const STATUS_COLUMNS = "first_unpaid_premium, payment_mode, date_of_commencement, premium_paying_term, maturity_date, policy_status, manual_status, plan_number, plan_term_premium_term";

export function matchesStatus(p: StatusPolicy, status?: string): boolean {
  const f = status ? STATUS_FILTER[status] : undefined;
  return !f || f.codes.includes(policyStatus(p).code);
}

/** Status and "next due date" are computed, so these filters run after fetching. */
export function needsPostFilter(f: PolicyFilters): boolean {
  return !!(f.status && STATUS_FILTER[f.status]) || dateRange(f)?.field === "due";
}

export function matchesPolicyFilters(p: StatusPolicy, f: PolicyFilters): boolean {
  if (!matchesStatus(p, f.status)) return false;
  const r = dateRange(f);
  if (r?.field === "due") {
    const due = p.first_unpaid_premium ? dueDateFromFup(p.first_unpaid_premium, p.date_of_commencement) : null;
    if (!due || (r.from && due < r.from) || (r.to && due > r.to)) return false;
  }
  return true;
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
  else if (f.mode === "none") b = b.is("payment_mode", null);
  if (f.agency && /^[0-9A-Z]{4,12}$/.test(f.agency)) b = b.eq("agency_code", f.agency);
  if (f.linked === "no") b = b.is("customer_id", null);
  if (f.fup === "overdue") b = b.lt("first_unpaid_premium", month);
  if (f.fup === "this") b = b.eq("first_unpaid_premium", month);
  if (f.fup === "next") b = b.eq("first_unpaid_premium", addMonths(month, 1));
  if (f.fup === "later") b = b.gt("first_unpaid_premium", addMonths(month, 1));
  if (f.fup === "none") b = b.is("first_unpaid_premium", null);
  // Marked statuses are stored, so they narrow the query; LIC-rule statuses exclude marked policies.
  const st = f.status ? STATUS_FILTER[f.status] : undefined;
  if (st) {
    const manual = Object.entries(MANUAL_STATUSES).filter(([, m]) => st.codes.includes(m.code)).map(([k]) => k);
    b = manual.length === st.codes.length ? b.in("manual_status", manual) : manual.length === 0 ? b.is("manual_status", null) : b;
  }
  const r = dateRange(f);
  if (r) {
    if (r.field === "due") {
      // Due date = F.U.P. month + D.O.C. day: narrow by month here, exact day in matchesPolicyFilters.
      if (r.from) b = b.gte("first_unpaid_premium", `${r.from.slice(0, 7)}-01`);
      if (r.to) b = b.lte("first_unpaid_premium", `${r.to.slice(0, 7)}-01`);
    } else {
      const col = r.field === "doc" ? "date_of_commencement" : "maturity_date";
      if (r.from) b = b.gte(col, r.from);
      if (r.to) b = b.lte(col, r.to);
    }
  }
  return b as Q;
}

/** Human-readable summary of active filters, e.g. for export titles. */
export function describePolicyFilters(f: PolicyFilters): string {
  const parts: string[] = [];
  const q = sanitizeSearch(f.q);
  if (q) parts.push(`search “${q}”`);
  if (f.mode && (PAYMENT_MODES as string[]).includes(f.mode)) parts.push(`mode ${f.mode}`);
  else if (f.mode === "none") parts.push("mode not set");
  if (f.fup && FUP_FILTER_LABEL[f.fup]) parts.push(f.fup === "this" ? `F.U.P. ${formatMonth(currentMonthIso())}` : FUP_FILTER_LABEL[f.fup].toLowerCase());
  if (f.agency) parts.push(`agency ${f.agency}`);
  if (f.linked === "no") parts.push("not linked to a customer");
  if (f.status && STATUS_FILTER[f.status]) parts.push(`status: ${STATUS_FILTER[f.status].label.toLowerCase()}`);
  const r = dateRange(f);
  if (r) parts.push(`${DATE_FIELDS[r.field]} ${r.from ? formatDate(r.from) : "…"} – ${r.to ? formatDate(r.to) : "…"}`);
  return parts.length ? parts.join(" · ") : "All policies";
}

export function pickPolicyFilters(sp: Record<string, string | undefined>): PolicyFilters {
  return { q: sp.q, mode: sp.mode, fup: sp.fup, agency: sp.agency, linked: sp.linked, sort: sp.sort, status: sp.status, date: sp.date, from: sp.from, to: sp.to };
}
