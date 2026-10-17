import { dueDateFromFup } from "./normalize.ts";
import { planInfo } from "../lic-plans.ts";

/**
 * Policy status from D.O.C., F.U.P., mode, PPT and maturity, following LIC's general rules:
 *  - In force:      next due date not reached yet.
 *  - Grace period:  due date passed, within grace (Monthly 15 days, other modes 30 days).
 *  - Lapsed:        grace over, premium unpaid. Revival is possible within 2 years of the
 *                   F.U.P. for policies issued from 1 Jan 2014 (5 years for older policies).
 *  - Paid-up:       lapsed after at least 3 full years of premiums (non-term plans): the
 *                   policy keeps a reduced paid-up value.
 *  - Fully paid:    premium paying term complete — in force till maturity, no more premium.
 *  - Matured:       maturity date reached.
 * These are guidelines; exact rights depend on the plan's policy conditions.
 */
export type PolicyStatusCode = "INFORCE" | "GRACE" | "LAPSED" | "PAID_UP" | "FULLY_PAID" | "MATURED" | "UNKNOWN";

export interface PolicyStatus {
  code: PolicyStatusCode;
  /** Due date (INFORCE/GRACE/LAPSED), grace end (GRACE), revival deadline (LAPSED/PAID_UP). */
  dueDate: string | null;
  graceEnd: string | null;
  revivalUntil: string | null;
  revivalOpen: boolean;
}

export interface StatusPolicy {
  first_unpaid_premium: string | null;
  payment_mode: string | null;
  date_of_commencement: string | null;
  premium_paying_term?: number | null;
  maturity_date?: string | null;
  policy_status?: string | null;
  plan_number?: string | null;
  plan_term_premium_term?: string | null;
}

const GRACE_DAYS: Record<string, number> = { Monthly: 15, SSS: 15 };

/** Today in India as "YYYY-MM-DD". */
export function todayIst(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function addYears(iso: string, years: number): string {
  const y = Number(iso.slice(0, 4)) + years;
  const m = iso.slice(5, 7);
  const day = Math.min(Number(iso.slice(8, 10)), new Date(Date.UTC(y, Number(m), 0)).getUTCDate());
  return `${y}-${m}-${String(day).padStart(2, "0")}`;
}

function monthsBetween(a: string, b: string): number {
  return (Number(b.slice(0, 4)) - Number(a.slice(0, 4))) * 12 + (Number(b.slice(5, 7)) - Number(a.slice(5, 7)));
}

export function policyStatus(p: StatusPolicy, today = todayIst()): PolicyStatus {
  const base = { dueDate: null, graceEnd: null, revivalUntil: null, revivalOpen: false };
  if (p.maturity_date && p.maturity_date <= today) return { code: "MATURED", ...base };
  if (p.payment_mode === "Single") return { code: "FULLY_PAID", ...base };

  const fup = p.first_unpaid_premium;
  if (!fup) return { code: p.policy_status === "No premium due" ? "FULLY_PAID" : "UNKNOWN", ...base };

  // Premium paying term complete: the F.U.P. has reached D.O.C. + PPT years.
  if (p.date_of_commencement && p.premium_paying_term && p.premium_paying_term > 0) {
    const lastMonth = `${addYears(p.date_of_commencement, p.premium_paying_term).slice(0, 7)}-01`;
    if (fup >= lastMonth) return { code: "FULLY_PAID", ...base };
  }

  const due = dueDateFromFup(fup, p.date_of_commencement);
  if (!due) return { code: "UNKNOWN", ...base };
  if (due >= today) return { code: "INFORCE", ...base, dueDate: due };

  const graceEnd = addDays(due, GRACE_DAYS[p.payment_mode ?? ""] ?? 30);
  if (today <= graceEnd) return { code: "GRACE", ...base, dueDate: due, graceEnd };

  const issuedFrom2014 = !p.date_of_commencement || p.date_of_commencement >= "2014-01-01";
  let revivalUntil = addYears(due, issuedFrom2014 ? 2 : 5);
  if (p.maturity_date && p.maturity_date < revivalUntil) revivalUntil = p.maturity_date;
  const revivalOpen = today <= revivalUntil;

  const yearsPaid = p.date_of_commencement ? monthsBetween(p.date_of_commencement, fup) / 12 : 0;
  const isTerm = planInfo(p)?.kind === "term";
  const code: PolicyStatusCode = yearsPaid >= 3 && !isTerm ? "PAID_UP" : "LAPSED";
  return { code, dueDate: due, graceEnd, revivalUntil, revivalOpen };
}

const d = (iso: string | null) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : "—");

/** English label + one-line explanation for the agent screens and PDFs. */
export function statusText(s: PolicyStatus): { label: string; detail: string } {
  switch (s.code) {
    case "INFORCE":
      return { label: "In force", detail: `Premiums up to date · next due ${d(s.dueDate)}` };
    case "GRACE":
      return { label: "Grace period", detail: `Premium due ${d(s.dueDate)} · pay by ${d(s.graceEnd)} to keep cover` };
    case "LAPSED":
      return {
        label: "Lapsed",
        detail: s.revivalOpen ? `Unpaid since ${d(s.dueDate)} · revival possible till ${d(s.revivalUntil)}` : `Unpaid since ${d(s.dueDate)} · revival period over`,
      };
    case "PAID_UP":
      return {
        label: "Paid-up (reduced)",
        detail: s.revivalOpen
          ? `3+ years paid, then stopped · reduced paid-up value · revival possible till ${d(s.revivalUntil)}`
          : "3+ years paid, then stopped · reduced paid-up value",
      };
    case "FULLY_PAID":
      return { label: "Fully paid", detail: "Premium paying term complete · in force till maturity" };
    case "MATURED":
      return { label: "Matured", detail: "Maturity date reached · maturity benefit due" };
    default:
      return { label: "Status unknown", detail: "F.U.P. not available" };
  }
}

/** Tailwind classes per status for badges. */
export const STATUS_TONE: Record<PolicyStatusCode, string> = {
  INFORCE: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  GRACE: "bg-amber-50 text-amber-700 ring-amber-200",
  LAPSED: "bg-rose-50 text-rose-700 ring-rose-200",
  PAID_UP: "bg-orange-50 text-orange-700 ring-orange-200",
  FULLY_PAID: "bg-teal-50 text-teal-700 ring-teal-200",
  MATURED: "bg-violet-50 text-violet-700 ring-violet-200",
  UNKNOWN: "bg-slate-100 text-slate-600 ring-slate-200",
};
