import { MODE_MONTHS } from "./normalize.ts";

/**
 * Premium calendar for one policy year.
 *
 * A policy year runs 12 months from the D.O.C. month (anniversary to anniversary).
 * Installments fall every `MODE_MONTHS[mode]` months starting at the D.O.C. month.
 * An installment month before the F.U.P. is paid; from the F.U.P. on it is unpaid —
 * "due" once the month has arrived, "upcoming" after that. When a new policy year
 * starts, its installments are all unpaid until the F.U.P. moves past them.
 */
export type ScheduleStatus = "paid" | "due" | "upcoming" | "none" | "unknown";

export interface ScheduleMonth {
  month: string; // "YYYY-MM-01"
  status: ScheduleStatus;
}

export interface PremiumYear {
  yearNumber: number; // 1-based policy year
  start: string;
  end: string;
  months: ScheduleMonth[]; // always 12 calendar months; non-premium months are "none"
  premiumMonthIndexes: number[]; // month-of-year (0–11) that carry a premium
  pptOver: boolean;
  hasPrev: boolean;
  hasNext: boolean;
}

function addMonths(monthIso: string, n: number): string {
  const y = Number(monthIso.slice(0, 4));
  const m = Number(monthIso.slice(5, 7)) - 1 + n;
  const yy = y + Math.floor(m / 12);
  const mm = ((m % 12) + 12) % 12;
  return `${yy}-${String(mm + 1).padStart(2, "0")}-01`;
}

function monthsBetween(a: string, b: string): number {
  return (Number(b.slice(0, 4)) - Number(a.slice(0, 4))) * 12 + (Number(b.slice(5, 7)) - Number(a.slice(5, 7)));
}

export function premiumYear(opts: {
  fup: string | null;
  mode: string | null;
  doc: string | null;
  ppt: number | null;
  noPremiumDue: boolean;
  today: string; // current month "YYYY-MM-01"
  offset?: number; // 0 = the policy year containing today
}): PremiumYear | null {
  const step = opts.mode ? MODE_MONTHS[opts.mode] : undefined;
  const anchor = opts.doc ? `${opts.doc.slice(0, 7)}-01` : opts.fup;
  if (!step || !anchor) return null;

  const current = Math.max(0, Math.floor(monthsBetween(anchor, opts.today) / 12));
  const last = opts.ppt && opts.ppt > 0 ? opts.ppt - 1 : null;
  let k = current + (opts.offset ?? 0);
  if (k < 0) k = 0;
  if (last !== null && k > last + 1) k = last + 1;

  const start = addMonths(anchor, 12 * k);
  const pptOver = last !== null && k > last;
  const months: ScheduleMonth[] = [];
  const premiumMonthIndexes: number[] = [];
  for (let i = 0; i < 12; i++) {
    const month = addMonths(start, i);
    const isPremium = !pptOver && i % step === 0;
    let status: ScheduleStatus = "none";
    if (isPremium) {
      premiumMonthIndexes.push(Number(month.slice(5, 7)) - 1);
      if (opts.noPremiumDue && !opts.fup) status = "paid";
      else if (!opts.fup) status = "unknown";
      else if (month < opts.fup) status = "paid";
      else status = month <= opts.today ? "due" : "upcoming";
    }
    months.push({ month, status });
  }

  return {
    yearNumber: k + 1,
    start,
    end: addMonths(start, 11),
    months,
    premiumMonthIndexes,
    pptOver,
    hasPrev: k > 0,
    hasNext: last === null ? k < current + 5 : k < last,
  };
}
