/*
 * Maturity / bonus / surrender / loan values per policy (table policy_value_entries).
 * Each update is a new row with its own "as on" date; the latest row is the current value.
 * Maturity falls back to policies.maturity_amount (from the agent app) when no row exists.
 */

export const VALUE_KINDS = ["MATURITY", "BONUS", "SURRENDER", "LOAN"] as const;
export type ValueKind = (typeof VALUE_KINDS)[number];

export const SHOW_COLUMN = {
  MATURITY: "show_maturity",
  BONUS: "show_bonus",
  SURRENDER: "show_surrender",
  LOAN: "show_loan",
} as const satisfies Record<ValueKind, string>;

export const VALUE_LABEL: Record<ValueKind, string> = {
  MATURITY: "Maturity",
  BONUS: "Bonus",
  SURRENDER: "Surrender value",
  LOAN: "Loan",
};

/** URL keys for ?show= on PDF exports. */
export const VALUE_PARAM: Record<ValueKind, string> = { MATURITY: "maturity", BONUS: "bonus", SURRENDER: "surrender", LOAN: "loan" };

export const VALUE_ENTRY_COLS = "id, policy_id, kind, amount, interest_amount, loan_date, as_on, note, created_at, updated_at";

export interface ValueEntry {
  id: string;
  policy_id: string;
  kind: ValueKind;
  amount: number;
  interest_amount: number | null;
  loan_date: string | null;
  as_on: string;
  note: string | null;
  created_at: string;
  updated_at: string | null;
}

/** The value shown for one kind: latest entry, or the imported maturity amount. */
export interface CurrentValue {
  amount: number;
  as_on: string | null;
  interest_amount: number | null;
  loan_date: string | null;
}
export type PolicyValues = Partial<Record<ValueKind, CurrentValue>>;

export interface ValuePolicyFields {
  maturity_amount?: number | string | null;
  loan_closed_on?: string | null;
  show_maturity?: boolean | null;
  show_bonus?: boolean | null;
  show_surrender?: boolean | null;
  show_loan?: boolean | null;
}

/** Newest first: by as-on date, then by entry time. */
export function sortEntries<T extends Pick<ValueEntry, "as_on" | "created_at">>(entries: T[]): T[] {
  return [...entries].sort((a, b) => b.as_on.localeCompare(a.as_on) || b.created_at.localeCompare(a.created_at));
}

/** Current value per kind for one policy. A closed loan is left out. */
export function currentValues(p: ValuePolicyFields, entries: ValueEntry[]): PolicyValues {
  const out: PolicyValues = {};
  for (const e of sortEntries(entries)) {
    if (out[e.kind]) continue;
    out[e.kind] = {
      amount: Number(e.amount),
      as_on: e.as_on,
      interest_amount: e.interest_amount === null ? null : Number(e.interest_amount),
      loan_date: e.loan_date,
    };
  }
  if (!out.MATURITY && p.maturity_amount !== null && p.maturity_amount !== undefined && Number(p.maturity_amount) > 0) {
    out.MATURITY = { amount: Number(p.maturity_amount), as_on: null, interest_amount: null, loan_date: null };
  }
  if (p.loan_closed_on) delete out.LOAN;
  return out;
}

/** Only the kinds switched on for the customer. */
export function customerValues(p: ValuePolicyFields, entries: ValueEntry[]): PolicyValues {
  const all = currentValues(p, entries);
  const out: PolicyValues = {};
  for (const k of VALUE_KINDS) if (all[k] && p[SHOW_COLUMN[k]]) out[k] = all[k];
  return out;
}

/** Only the kinds picked in the PDF dialog. */
export function pickValues(values: PolicyValues, kinds: ReadonlySet<ValueKind>): PolicyValues {
  const out: PolicyValues = {};
  for (const k of VALUE_KINDS) if (values[k] && kinds.has(k)) out[k] = values[k];
  return out;
}

/** "maturity,loan" → {MATURITY, LOAN}. Unknown keys are ignored. */
export function parseShowParam(v: string | null): Set<ValueKind> {
  const keys = new Set((v ?? "").split(",").map((s) => s.trim().toLowerCase()));
  return new Set(VALUE_KINDS.filter((k) => keys.has(VALUE_PARAM[k])));
}

/** Groups entries by policy id. */
export function entriesByPolicy(entries: ValueEntry[]): Map<string, ValueEntry[]> {
  const m = new Map<string, ValueEntry[]>();
  for (const e of entries) {
    const list = m.get(e.policy_id);
    if (list) list.push(e);
    else m.set(e.policy_id, [e]);
  }
  return m;
}

/** Which kinds any of these policies has (for the PDF dialog); `on` when shown to the customer on any of them. */
export function pdfExtras(policies: (ValuePolicyFields & { id: string })[], entries: ValueEntry[]): { kind: ValueKind; on: boolean }[] {
  const by = entriesByPolicy(entries);
  return VALUE_KINDS.flatMap((k) => {
    const has = policies.filter((p) => currentValues(p, by.get(p.id) ?? [])[k]);
    return has.length ? [{ kind: k, on: has.some((p) => !!p[SHOW_COLUMN[k]]) }] : [];
  });
}

export const VALUE_POLICY_COLS = "maturity_amount, loan_closed_on, show_maturity, show_bonus, show_surrender, show_loan";
