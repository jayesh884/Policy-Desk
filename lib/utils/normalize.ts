/**
 * Normalization helpers shared by every importer and by manual forms.
 * These are pure functions (no imports) so they can be unit tested directly.
 *
 * Dates are represented as ISO strings ("YYYY-MM-DD") everywhere in the app
 * to avoid timezone drift. Months (F.U.P., due month) are ISO dates on day 1.
 */

export type PaymentMode = "Monthly" | "Quarterly" | "Half-Yearly" | "Yearly" | "SSS" | "Single";
export const PAYMENT_MODES: PaymentMode[] = ["Monthly", "Quarterly", "Half-Yearly", "Yearly", "SSS", "Single"];

/** "LIC0247287J" / " lic 0247287j " -> "0247287J". Meaningful characters are never removed. */
export function normalizeAgencyCode(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  let s = String(value).toUpperCase().replace(/\s+/g, "");
  if (s.startsWith("LIC")) s = s.slice(3);
  if (!/^[0-9A-Z]{4,12}$/.test(s)) return null;
  return s;
}

/** Policy numbers are digit strings. Excel may deliver them as numbers; whitespace is trimmed. */
export function normalizePolicyNumber(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "number") {
    if (!Number.isInteger(value) || value < 0) return null;
    value = String(value);
  }
  const s = String(value).replace(/\s+/g, "");
  if (!/^[0-9]{6,12}$/.test(s)) return null;
  return s;
}

/** Cleans a display name: collapses whitespace, trims. Case is preserved. */
export function cleanName(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const s = String(value).replace(/\s+/g, " ").trim();
  return s.length ? s : null;
}

/** Grouping key for customers: upper case, punctuation removed, single spaces. */
export function nameKey(value: string): string {
  return value
    .toUpperCase()
    .replace(/\(LA\)|-\s*L\.?A\.?$/g, " ")
    .replace(/[^A-Z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Token-set comparison so "VAISHNAV H" and "H VAISHNAV" count as the same name. */
export function namesLookAlike(a: string | null, b: string | null): boolean {
  if (!a || !b) return true;
  const ta = new Set(nameKey(a).split(" ").filter((t) => t.length > 1));
  const tb = new Set(nameKey(b).split(" ").filter((t) => t.length > 1));
  if (ta.size === 0 || tb.size === 0) return true;
  let shared = 0;
  for (const t of ta) if (tb.has(t)) shared++;
  return shared >= Math.min(ta.size, tb.size, 2) || shared / Math.min(ta.size, tb.size) >= 0.5;
}

/** Indian mobile numbers: strips +91 / 0 prefix and separators. Returns null if not 10 digits. */
export function normalizeMobile(value: unknown): string | null {
  if (value === null || value === undefined || value === "") return null;
  let s = String(typeof value === "number" ? Math.trunc(value) : value).replace(/[\s\-().]/g, "");
  if (s.startsWith("+91")) s = s.slice(3);
  else if (s.length === 12 && s.startsWith("91")) s = s.slice(2);
  else if (s.length === 11 && s.startsWith("0")) s = s.slice(1);
  return /^[6-9][0-9]{9}$/.test(s) ? s : null;
}

/** Parses Indian-formatted amounts: "2,11,506.00" -> 211506. Returns null if not numeric. */
export function parseAmount(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "number") return Number.isFinite(value) ? round2(value) : null;
  const s = String(value).replace(/[,\s₹]/g, "").replace(/^Rs\.?/i, "");
  if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
  return round2(Number(s));
}

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function pad(n: number, len = 2): string {
  return String(n).padStart(len, "0");
}

export function isValidYmd(y: number, m: number, d: number): boolean {
  if (y < 1900 || y > 2200 || m < 1 || m > 12 || d < 1) return false;
  return d <= new Date(Date.UTC(y, m, 0)).getUTCDate();
}

export function toIsoDate(y: number, m: number, d: number): string | null {
  return isValidYmd(y, m, d) ? `${y}-${pad(m)}-${pad(d)}` : null;
}

/** Converts an Excel serial date (1900 system) to ISO without touching local timezones. */
export function excelSerialToIso(serial: number): string | null {
  if (!Number.isFinite(serial) || serial < 1 || serial > 120000) return null;
  // Excel's day 60 is the fictitious 1900-02-29; serials after it are shifted by one.
  const days = Math.floor(serial) - (serial > 60 ? 1 : 0);
  const ms = Date.UTC(1899, 11, 31) + days * 86400000;
  const d = new Date(ms);
  return toIsoDate(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
}

/**
 * Parses a calendar date. Indian sources use day-first order (dd/mm/yyyy),
 * which is assumed for every slash/dash/dot separated value.
 */
export function parseDate(value: unknown): string | null {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "number") return excelSerialToIso(value);
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null;
    return toIsoDate(value.getFullYear(), value.getMonth() + 1, value.getDate());
  }
  const s = String(value).trim();
  let m = /^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4})$/.exec(s);
  if (m) return toIsoDate(Number(m[3]), Number(m[2]), Number(m[1]));
  m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ].*)?$/.exec(s);
  if (m) return toIsoDate(Number(m[1]), Number(m[2]), Number(m[3]));
  m = /^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2})$/.exec(s);
  if (m) {
    const yy = Number(m[3]);
    return toIsoDate(yy >= 50 ? 1900 + yy : 2000 + yy, Number(m[2]), Number(m[1]));
  }
  return null;
}

/**
 * Parses an F.U.P. / due month. Accepts "MM/YYYY" (due list) or a full date
 * (Excel master, where the day equals the D.O.C. day). Returns "YYYY-MM-01".
 */
export function parseMonth(value: unknown): string | null {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "string") {
    const m = /^\s*(\d{1,2})[/\-.](\d{4})\s*$/.exec(value);
    if (m) return toIsoDate(Number(m[2]), Number(m[1]), 1);
  }
  const iso = parseDate(value);
  return iso ? `${iso.slice(0, 7)}-01` : null;
}

export function monthToDisplay(iso: string | null | undefined): string {
  if (!iso) return "—";
  return `${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
}

export function compareMonths(a: string, b: string): number {
  return a.slice(0, 7) < b.slice(0, 7) ? -1 : a.slice(0, 7) > b.slice(0, 7) ? 1 : 0;
}

const MODE_MAP: Record<string, PaymentMode> = {
  MLY: "Monthly", M: "Monthly", MONTHLY: "Monthly", MTH: "Monthly",
  QLY: "Quarterly", Q: "Quarterly", QUARTERLY: "Quarterly", QTY: "Quarterly",
  HLY: "Half-Yearly", H: "Half-Yearly", HALFYEARLY: "Half-Yearly", HYLY: "Half-Yearly",
  YLY: "Yearly", Y: "Yearly", YEARLY: "Yearly", ANNUAL: "Yearly", ANNUALLY: "Yearly",
  SSS: "SSS", SAL: "SSS",
  SGL: "Single", SINGLE: "Single", SNG: "Single",
};

export function normalizeMode(value: unknown): PaymentMode | null {
  if (value === null || value === undefined) return null;
  const key = String(value).toUpperCase().replace(/[^A-Z]/g, "");
  return MODE_MAP[key] ?? null;
}

export interface PlanTerm {
  raw: string;
  plan: string;
  term: number | null;
  ppt: number | null;
}

/** "834/24/19" -> plan 834, term 24, PPT 19. "921/25" -> plan 921, term 25. */
export function parsePlanTerm(value: unknown): PlanTerm | null {
  if (value === null || value === undefined || value === "") return null;
  const raw = String(value).replace(/\s+/g, "");
  const m = /^(\d{1,4})[/-](\d{1,3})(?:[/-](\d{1,3}))?$/.exec(raw);
  if (!m) return null;
  return { raw, plan: m[1], term: Number(m[2]), ppt: m[3] ? Number(m[3]) : null };
}

/** Next due date implied by F.U.P. month + D.O.C. day (clamped to month end). */
export function dueDateFromFup(fupMonth: string | null, doc: string | null): string | null {
  if (!fupMonth) return null;
  const y = Number(fupMonth.slice(0, 4));
  const m = Number(fupMonth.slice(5, 7));
  const day = doc ? Number(doc.slice(8, 10)) : 1;
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return toIsoDate(y, m, Math.min(day, last));
}

/** Months between installments for each payment mode (Single premium has none). */
export const MODE_MONTHS: Record<string, number> = { Monthly: 1, SSS: 1, Quarterly: 3, "Half-Yearly": 6, Yearly: 12 };

/** F.U.P. month one installment earlier, by payment mode. Null when not applicable. */
export function prevFupMonth(fupMonth: string | null, mode: string | null): string | null {
  const step = mode ? MODE_MONTHS[mode] : undefined;
  if (!fupMonth || !step) return null;
  const y = Number(fupMonth.slice(0, 4));
  const m = Number(fupMonth.slice(5, 7)) - 1 - step;
  const yy = y + Math.floor(m / 12);
  return `${yy}-${String((((m % 12) + 12) % 12) + 1).padStart(2, "0")}-01`;
}

/** F.U.P. month after one installment is paid, by payment mode. Null when not applicable. */
export function nextFupMonth(fupMonth: string | null, mode: string | null): string | null {
  const step = mode ? MODE_MONTHS[mode] : undefined;
  if (!fupMonth || !step) return null;
  const y = Number(fupMonth.slice(0, 4));
  const m = Number(fupMonth.slice(5, 7)) - 1 + step;
  return `${y + Math.floor(m / 12)}-${String((m % 12) + 1).padStart(2, "0")}-01`;
}
