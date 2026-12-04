import { dueDateFromFup } from "./normalize.ts";
import { planInfo } from "../lic-plans.ts";

/**
 * Policy status from D.O.C., F.U.P., mode, PPT and maturity, following LIC's general rules:
 *  - In force:      next due date not reached yet.
 *  - Grace period:  due date passed, within grace (Monthly 15 days, other modes 30 days).
 *  - Lapsed:        grace over, premium unpaid; can be revived within 5 years of the F.U.P.
 *  - Paid-up:       lapsed after at least 3 full years of premiums (non-term plans): the
 *                   policy keeps a reduced paid-up value; revivable within 5 years.
 *  - Closed:        F.U.P. more than 5 years old — revival is no longer possible (a paid-up
 *                   policy still keeps its reduced paid-up value until maturity).
 *  - Fully paid:    premium paying term complete — in force till maturity, no more premium.
 *  - Matured:       maturity date reached.
 * These are guidelines; exact rights depend on the plan's policy conditions.
 * A status the agent marks by hand (surrendered, FP cheque dishonour, death claim, closed)
 * overrides all of the above.
 */
export type ManualStatusCode = "SURRENDERED" | "FP_CHEQUE_DISHONOUR" | "DEATH_CLAIM" | "MARKED_CLOSED";
export type PolicyStatusCode = "INFORCE" | "GRACE" | "LAPSED" | "PAID_UP" | "CLOSED" | "FULLY_PAID" | "MATURED" | "UNKNOWN" | ManualStatusCode;

/** Stored value of policies.manual_status → status code and label. */
export const MANUAL_STATUSES: Record<string, { code: ManualStatusCode; label: string; detail: string }> = {
  SURRENDERED: { code: "SURRENDERED", label: "Surrendered", detail: "Policy surrendered · no further premium" },
  FP_CHEQUE_DISHONOUR: { code: "FP_CHEQUE_DISHONOUR", label: "FP cheque dishonour", detail: "First premium cheque dishonoured · policy not in force" },
  DEATH_CLAIM: { code: "DEATH_CLAIM", label: "Death claim", detail: "Death claim · no further premium" },
  CLOSED: { code: "MARKED_CLOSED", label: "Closed", detail: "Marked closed by agent · no further premium" },
};

export function isManualStatus(code: PolicyStatusCode): code is ManualStatusCode {
  return code === "SURRENDERED" || code === "FP_CHEQUE_DISHONOUR" || code === "DEATH_CLAIM" || code === "MARKED_CLOSED";
}

export interface PolicyStatus {
  code: PolicyStatusCode;
  /** Due date (INFORCE/GRACE/LAPSED), grace end (GRACE), revival deadline (LAPSED/PAID_UP). */
  dueDate: string | null;
  graceEnd: string | null;
  revivalUntil: string | null;
  revivalOpen: boolean;
  /** CLOSED only: the policy had acquired a reduced paid-up value before lapsing. */
  paidUpValue: boolean;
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
  manual_status?: string | null;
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
  const base = { dueDate: null, graceEnd: null, revivalUntil: null, revivalOpen: false, paidUpValue: false };
  const manual = p.manual_status ? MANUAL_STATUSES[p.manual_status] : undefined;
  if (manual) return { code: manual.code, ...base };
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

  let revivalUntil = addYears(due, 5);
  if (p.maturity_date && p.maturity_date < revivalUntil) revivalUntil = p.maturity_date;
  const revivalOpen = today <= revivalUntil;

  const yearsPaid = p.date_of_commencement ? monthsBetween(p.date_of_commencement, fup) / 12 : 0;
  const isTerm = planInfo(p)?.kind === "term";
  const paidUpValue = yearsPaid >= 3 && !isTerm;
  if (!revivalOpen) return { code: "CLOSED", dueDate: due, graceEnd, revivalUntil, revivalOpen, paidUpValue };
  return { code: paidUpValue ? "PAID_UP" : "LAPSED", dueDate: due, graceEnd, revivalUntil, revivalOpen, paidUpValue };
}

/** Statuses after which no premium is ever due again. */
const NO_MORE_PREMIUM: ReadonlySet<PolicyStatusCode> = new Set<PolicyStatusCode>([
  "FULLY_PAID",
  "MATURED",
  "SURRENDERED",
  "FP_CHEQUE_DISHONOUR",
  "DEATH_CLAIM",
  "MARKED_CLOSED",
]);

/**
 * Is a premium still owed on this policy? False once all premiums are paid (F.U.P. reached
 * D.O.C. + PPT, single premium), at maturity, or when marked surrendered / death claim / closed.
 * Dues, reminders, "next due" and "I have paid" all use this.
 */
export function hasPremiumDue(p: StatusPolicy, today = todayIst()): boolean {
  return !!p.first_unpaid_premium && !NO_MORE_PREMIUM.has(policyStatus(p, today).code);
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
      return { label: "Lapsed", detail: `Unpaid since ${d(s.dueDate)} · revival possible till ${d(s.revivalUntil)}` };
    case "PAID_UP":
      return { label: "Paid-up (reduced)", detail: `3+ years paid, then stopped · reduced paid-up value · revival possible till ${d(s.revivalUntil)}` };
    case "CLOSED":
      return {
        label: "Closed",
        detail: s.paidUpValue
          ? `Unpaid since ${d(s.dueDate)} (5+ years) · cannot be revived · reduced paid-up value payable at maturity`
          : `Unpaid since ${d(s.dueDate)} (5+ years) · cannot be revived`,
      };
    case "FULLY_PAID":
      return { label: "Fully paid", detail: "Premium paying term complete · in force till maturity" };
    case "MATURED":
      return { label: "Matured", detail: "Maturity date reached · maturity benefit due" };
    case "SURRENDERED":
    case "FP_CHEQUE_DISHONOUR":
    case "DEATH_CLAIM":
    case "MARKED_CLOSED": {
      const m = Object.values(MANUAL_STATUSES).find((x) => x.code === s.code)!;
      return { label: m.label, detail: m.detail };
    }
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
  CLOSED: "bg-slate-200 text-slate-700 ring-slate-300",
  FULLY_PAID: "bg-teal-50 text-teal-700 ring-teal-200",
  MATURED: "bg-blue-50 text-blue-700 ring-blue-200",
  UNKNOWN: "bg-slate-100 text-slate-600 ring-slate-200",
  SURRENDERED: "bg-red-100 text-red-700 ring-red-300",
  FP_CHEQUE_DISHONOUR: "bg-red-100 text-red-700 ring-red-300",
  DEATH_CLAIM: "bg-red-100 text-red-700 ring-red-300",
  MARKED_CLOSED: "bg-red-100 text-red-700 ring-red-300",
};
