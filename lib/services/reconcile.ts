/**
 * Reconciliation engine shared by all three importers.
 *
 * Input: a parsed file and a snapshot of the matching database rows.
 * Output: one staging record per source row with a classification, the
 * action applying it would take, proposed field changes (old -> new), and
 * a default decision. Nothing here writes to the database.
 *
 * Field-ownership rules (see README "Data source priority"):
 *   Excel Master    -> baseline policy + customer fields. Never moves F.U.P. backwards.
 *   Premium Due     -> F.U.P. and due-list bookkeeping only. F.U.P. only moves forward.
 *   Commission Bill -> recorded as commission entries. Commission for a DueDt means that
 *                      installment is paid, so F.U.P. moves (forward only) to the next installment.
 */
import { compareMonths, monthToDisplay, namesLookAlike, nextFupMonth } from "../utils/normalize.ts";

const formatDay = (iso: string) => iso.slice(0, 10).split("-").reverse().join("/");
import type { CommissionValue, DueListValue, ExcelMasterValue, ParsedFile, ParsedRow } from "../importers/types.ts";

export type Classification =
  | "NEW_POLICY"
  | "UNCHANGED"
  | "CHANGED"
  | "FUP_CHANGED"
  | "UNMATCHED"
  | "DUPLICATE"
  | "INVALID"
  | "CONFLICT"
  | "MANUAL_REVIEW"
  | "COMMISSION";
export type StagingAction = "CREATE" | "UPDATE" | "RECORD" | "NONE";
export type Decision = "PENDING" | "APPROVED" | "REJECTED";

export interface ExistingPolicy {
  id: string;
  customer_id: string | null;
  agency_code: string;
  policy_number: string;
  policyholder_name: string;
  first_unpaid_premium: string | null;
  first_unpaid_premium_source: string | null;
  sum_assured: number | null;
  plan_term_premium_term: string | null;
  plan_number: string | null;
  policy_term: number | null;
  premium_paying_term: number | null;
  date_of_commencement: string | null;
  payment_mode: string | null;
  premium_amount: number | null;
  due_list_month: string | null;
  due_list_flag: string | null;
  due_list_installments: number | null;
  due_list_total_premium: number | null;
  maturity_date: string | null;
  policy_status: string | null;
}

export interface ExistingCustomer {
  id: string;
  full_name: string;
  name_key: string;
  date_of_birth: string | null;
  mobile_number: string | null;
  address: string | null;
}

export interface Snapshot {
  /** key = `${agency_code}|${policy_number}` */
  policies: Map<string, ExistingPolicy>;
  /** policy_number -> agency codes it exists under (to spot cross-agency clashes) */
  policyNumberAgencies: Map<string, string[]>;
  customers: Map<string, ExistingCustomer>;
  /** key = `${name_key}|${dob}` -> customer */
  customersByNameDob: Map<string, ExistingCustomer>;
  /** commission keys already stored: `${agency}|${policy}|${due_date}|${period}|${batch}` */
  commissionKeys: Set<string>;
}

export type FieldChange = { old: string | null; new: string | null };

export interface StagingRecord {
  row_number: number;
  agency_code: string | null;
  policy_number: string | null;
  source_values: Record<string, unknown>;
  normalized_values: Record<string, unknown>;
  matched_policy_id: string | null;
  matched_customer_id: string | null;
  classification: Classification;
  action: StagingAction;
  proposed_changes: Record<string, FieldChange>;
  validation_errors: string[];
  conflict_details: string[];
  notes: string[];
  decision: Decision;
}

export interface ReconcileCounts {
  total: number;
  matched: number;
  new: number;
  updated: number;
  unchanged: number;
  unmatched: number;
  invalid: number;
  duplicate: number;
  review: number;
}

export const policyKey = (agency: string, policy: string) => `${agency}|${policy}`;

function str(v: unknown): string | null {
  if (v === null || v === undefined || v === "") return null;
  return String(v);
}

function sameValue(a: unknown, b: unknown): boolean {
  if (a === null || a === undefined || a === "") return b === null || b === undefined || b === "";
  if (typeof a === "number" || typeof b === "number") return Number(a) === Number(b);
  return String(a) === String(b);
}

function baseRecord<T>(row: ParsedRow<T>, agency: string | null, policy: string | null): StagingRecord {
  return {
    row_number: row.rowNumber,
    agency_code: agency,
    policy_number: policy,
    source_values: row.source,
    normalized_values: (row.value ?? {}) as Record<string, unknown>,
    matched_policy_id: null,
    matched_customer_id: null,
    classification: "INVALID",
    action: "NONE",
    proposed_changes: {},
    validation_errors: [...row.errors],
    conflict_details: [],
    notes: [...row.warnings],
    decision: "REJECTED",
  };
}

function invalidRecord<T>(row: ParsedRow<T>): StagingRecord {
  const policy = typeof row.source["Policy No."] === "string" || typeof row.source.PolicyNo === "string"
    ? String(row.source["Policy No."] ?? row.source.PolicyNo)
    : null;
  return baseRecord(row, null, policy);
}

/** Marks duplicates inside one file. Returns rows to process normally plus finished duplicate records. */
function splitDuplicates<T>(
  rows: ParsedRow<T>[],
  keyOf: (v: T) => string,
): { primary: ParsedRow<T>[]; conflicted: Set<number>; duplicates: StagingRecord[]; conflictText: Map<number, string> } {
  const groups = new Map<string, ParsedRow<T>[]>();
  for (const r of rows) {
    if (!r.value) continue;
    const k = keyOf(r.value);
    groups.set(k, [...(groups.get(k) ?? []), r]);
  }
  const primary: ParsedRow<T>[] = [];
  const duplicates: StagingRecord[] = [];
  const conflicted = new Set<number>();
  const conflictText = new Map<number, string>();
  for (const group of groups.values()) {
    if (group.length === 1) {
      primary.push(group[0]);
      continue;
    }
    const allSame = group.every((r) => JSON.stringify(r.value) === JSON.stringify(group[0].value));
    if (allSame) {
      primary.push(group[0]);
      for (const dup of group.slice(1)) {
        const v = dup.value as unknown as { agency_code: string; policy_number: string };
        const rec = baseRecord(dup, v.agency_code, v.policy_number);
        rec.classification = "DUPLICATE";
        rec.notes.push(`Identical to row ${group[0].rowNumber}; ignored.`);
        duplicates.push(rec);
      }
    } else {
      const rowsText = group.map((r) => r.rowNumber).join(", ");
      for (const r of group) {
        primary.push(r);
        conflicted.add(r.rowNumber);
        conflictText.set(
          r.rowNumber,
          `This policy appears ${group.length} times in the file with different values (rows ${rowsText}). Approve only the correct row.`,
        );
      }
    }
  }
  return { primary, conflicted, duplicates, conflictText };
}

function counts(records: StagingRecord[]): ReconcileCounts {
  const c: ReconcileCounts = { total: records.length, matched: 0, new: 0, updated: 0, unchanged: 0, unmatched: 0, invalid: 0, duplicate: 0, review: 0 };
  for (const r of records) {
    if (r.matched_policy_id) c.matched++;
    if (r.classification === "NEW_POLICY") c.new++;
    if (r.classification === "CHANGED" || r.classification === "FUP_CHANGED") c.updated++;
    if (r.classification === "UNCHANGED") c.unchanged++;
    if (r.classification === "UNMATCHED") c.unmatched++;
    if (r.classification === "INVALID") c.invalid++;
    if (r.classification === "DUPLICATE") c.duplicate++;
    if (r.decision === "PENDING") c.review++;
  }
  return c;
}

function crossAgencyNote(snapshot: Snapshot, agency: string, policy: string): string | null {
  const others = (snapshot.policyNumberAgencies.get(policy) ?? []).filter((a) => a !== agency);
  return others.length
    ? `Policy number ${policy} already exists under agency code ${others.join(", ")}. Check that this is not the same policy.`
    : null;
}

// ---------------------------------------------------------------------------
// Excel Master
// ---------------------------------------------------------------------------
export function reconcileExcelMaster(file: ParsedFile<ExcelMasterValue>, snapshot: Snapshot) {
  const records: StagingRecord[] = file.rows.filter((r) => !r.value).map(invalidRecord);
  const { primary, conflicted, duplicates, conflictText } = splitDuplicates(file.rows, (v) => policyKey(v.agency_code, v.policy_number));
  records.push(...duplicates);

  // customer_id -> { field -> new value -> row numbers } to detect contradictory customer updates.
  const customerProposals = new Map<string, Map<string, Map<string, number[]>>>();

  for (const row of primary) {
    const v = row.value!;
    const rec = baseRecord(row, v.agency_code, v.policy_number);
    const existing = snapshot.policies.get(policyKey(v.agency_code, v.policy_number));

    if (!existing) {
      rec.classification = "NEW_POLICY";
      rec.action = "CREATE";
      rec.decision = "APPROVED";
      if (v.date_of_birth) {
        const c = snapshot.customersByNameDob.get(`${v.name_key}|${v.date_of_birth}`);
        if (c) {
          rec.matched_customer_id = c.id;
          rec.notes.push(`Will be added to existing customer "${c.full_name}" (same name and DOB).`);
        }
      } else {
        rec.notes.push("No DOB: a new customer profile will be created; link it manually if needed.");
      }
      const clash = crossAgencyNote(snapshot, v.agency_code, v.policy_number);
      if (clash) {
        rec.classification = "MANUAL_REVIEW";
        rec.decision = "PENDING";
        rec.conflict_details.push(clash);
      }
    } else {
      rec.matched_policy_id = existing.id;
      rec.matched_customer_id = existing.customer_id;
      const changes: Record<string, FieldChange> = {};
      const propose = (field: keyof ExistingPolicy, next: unknown, label: string) => {
        if (next === null || next === undefined) {
          if (existing[field] !== null && existing[field] !== undefined) rec.notes.push(`${label} is empty in the file; stored value kept.`);
          return;
        }
        if (!sameValue(existing[field], next)) changes[`policy.${field}`] = { old: str(existing[field]), new: str(next) };
      };

      if (!namesLookAlike(existing.policyholder_name, v.policyholder_name)) {
        rec.conflict_details.push(
          `Name in file "${v.policyholder_name}" is very different from stored "${existing.policyholder_name}". Confirm this is the same policy.`,
        );
      }
      propose("policyholder_name", v.policyholder_name, "Name");
      propose("sum_assured", v.sum_assured, "Sum Assured");
      propose("plan_term_premium_term", v.plan_term_premium_term, "Plan/T/PT");
      propose("plan_number", v.plan_number, "Plan");
      propose("policy_term", v.policy_term, "Term");
      propose("premium_paying_term", v.premium_paying_term, "Premium paying term");
      propose("date_of_commencement", v.date_of_commencement, "D.O.C.");
      propose("payment_mode", v.payment_mode, "Mode");
      propose("premium_amount", v.premium_amount, "Premium");
      propose("maturity_date", v.maturity_date, "Maturity date");
      if (v.policy_status && v.policy_status !== existing.policy_status) {
        changes["policy.policy_status"] = { old: existing.policy_status, new: v.policy_status };
        if (existing.first_unpaid_premium) {
          // LIC marks the policy as needing no further premium: clear the stored F.U.P.
          changes["policy.first_unpaid_premium"] = { old: existing.first_unpaid_premium, new: null };
        }
      }

      // F.U.P.: the master never moves it backwards (the due list owns F.U.P.).
      if (v.first_unpaid_premium) {
        if (!existing.first_unpaid_premium || compareMonths(v.first_unpaid_premium, existing.first_unpaid_premium) > 0) {
          changes["policy.first_unpaid_premium"] = { old: existing.first_unpaid_premium, new: v.first_unpaid_premium };
          if (!sameValue(existing.first_unpaid_premium_source, v.first_unpaid_premium_source)) {
            changes["policy.first_unpaid_premium_source"] = {
              old: existing.first_unpaid_premium_source,
              new: v.first_unpaid_premium_source,
            };
          }
        } else if (compareMonths(v.first_unpaid_premium, existing.first_unpaid_premium) < 0) {
          rec.notes.push(
            `Stored F.U.P. ${monthToDisplay(existing.first_unpaid_premium)} is newer than the master (${monthToDisplay(v.first_unpaid_premium)}); stored value kept.`,
          );
        }
      }

      if (existing.customer_id) {
        const customer = snapshot.customers.get(existing.customer_id);
        if (customer) {
          const customerField = (field: "date_of_birth" | "mobile_number" | "address", next: string | null) => {
            if (next === null) return;
            if (sameValue(customer[field], next)) return;
            changes[`customer.${field}`] = { old: customer[field], new: next };
            const byField = customerProposals.get(customer.id) ?? new Map<string, Map<string, number[]>>();
            const byValue = byField.get(field) ?? new Map<string, number[]>();
            byValue.set(next, [...(byValue.get(next) ?? []), row.rowNumber]);
            byField.set(field, byValue);
            customerProposals.set(customer.id, byField);
          };
          customerField("date_of_birth", v.date_of_birth);
          customerField("mobile_number", v.mobile_number);
          customerField("address", v.address);
          if (changes["customer.date_of_birth"]) {
            rec.conflict_details.push("DOB differs from the customer profile. DOB is used for customer portal verification.");
          }
        }
      } else {
        rec.notes.push("Policy is not linked to a customer; customer fields were not compared.");
      }

      rec.proposed_changes = changes;
      const keys = Object.keys(changes);
      if (keys.length === 0) {
        rec.classification = "UNCHANGED";
        rec.action = "NONE";
        rec.decision = "APPROVED";
      } else {
        rec.classification = keys.includes("policy.first_unpaid_premium") ? "FUP_CHANGED" : "CHANGED";
        rec.action = "UPDATE";
        rec.decision = "APPROVED";
      }
      if (rec.conflict_details.length) {
        rec.classification = "CONFLICT";
        rec.decision = "PENDING";
      }
    }

    if (conflicted.has(row.rowNumber)) {
      rec.classification = "CONFLICT";
      rec.decision = "PENDING";
      rec.conflict_details.push(conflictText.get(row.rowNumber)!);
    }
    records.push(rec);
  }

  // Several policies of one customer proposing customer-field changes:
  // identical proposals are kept on the first row only; contradictory ones become conflicts.
  for (const byField of customerProposals.values()) {
    for (const [field, byValue] of byField) {
      const key = `customer.${field}`;
      if (byValue.size > 1) {
        const all = [...byValue.entries()].map(([val, rows]) => `"${val}" (rows ${rows.join(", ")})`).join(" vs ");
        for (const rows of byValue.values()) {
          for (const rn of rows) {
            const rec = records.find((r) => r.row_number === rn)!;
            rec.classification = "CONFLICT";
            rec.decision = "PENDING";
            rec.conflict_details.push(`Policies of the same customer give different ${field.replace(/_/g, " ")}: ${all}.`);
          }
        }
        // Only one row may carry the change; keep it on the first row of each value group.
        for (const rows of byValue.values()) {
          for (const rn of rows.slice(1)) delete records.find((r) => r.row_number === rn)!.proposed_changes[key];
        }
      } else {
        const rows = [...byValue.values()][0];
        for (const rn of rows.slice(1)) {
          const rec = records.find((r) => r.row_number === rn)!;
          delete rec.proposed_changes[key];
          rec.notes.push(`Customer ${field.replace(/_/g, " ")} update is applied via row ${rows[0]}.`);
          if (Object.keys(rec.proposed_changes).length === 0 && rec.classification !== "CONFLICT") {
            rec.classification = "UNCHANGED";
            rec.action = "NONE";
          }
        }
      }
    }
  }

  records.sort((a, b) => a.row_number - b.row_number);
  return { records, counts: counts(records) };
}

// ---------------------------------------------------------------------------
// Premium Due List
// ---------------------------------------------------------------------------
export function reconcileDueList(file: ParsedFile<DueListValue>, snapshot: Snapshot) {
  const records: StagingRecord[] = file.rows.filter((r) => !r.value).map((r) => {
    const rec = invalidRecord(r);
    rec.policy_number = typeof r.source.PolicyNo === "string" ? r.source.PolicyNo : null;
    rec.agency_code = file.agencyCode;
    // A row we could not read confidently is never guessed at: it needs a human.
    rec.classification = "MANUAL_REVIEW";
    rec.decision = "REJECTED";
    return rec;
  });
  const { primary, conflicted, duplicates, conflictText } = splitDuplicates(file.rows, (v) => policyKey(v.agency_code, v.policy_number));
  records.push(...duplicates);

  for (const row of primary) {
    const v = row.value!;
    const rec = baseRecord(row, v.agency_code, v.policy_number);
    const existing = snapshot.policies.get(policyKey(v.agency_code, v.policy_number));

    if (v.flag === "LP") rec.notes.push("LIC flag LP: last premium.");
    if (v.flag === "MT") rec.notes.push("LIC flag MT: policy matures after this due.");
    if (v.installments_due > 1) rec.notes.push(`${v.installments_due} installments due (₹${v.total_premium.toLocaleString("en-IN")} in total).`);

    if (!existing) {
      // Policy not in master: added on apply (shown in the summary first).
      rec.classification = "NEW_POLICY";
      rec.action = "CREATE";
      rec.decision = "APPROVED";
      rec.notes.push("Not in Policy Master — will be added with F.U.P., mode, plan and premium from this due list. Link it to a customer afterwards.");
      const clash = crossAgencyNote(snapshot, v.agency_code, v.policy_number);
      if (clash) {
        rec.classification = "MANUAL_REVIEW";
        rec.decision = "PENDING";
        rec.conflict_details.push(clash);
      }
      rec.normalized_values = {
        ...v,
        plan_term_premium_term: v.plan_term,
        premium_amount: v.installment_premium,
        policy_term: v.policy_term,
      };
    } else {
      rec.matched_policy_id = existing.id;
      rec.matched_customer_id = existing.customer_id;
      const changes: Record<string, FieldChange> = {};
      const cmp = existing.first_unpaid_premium ? compareMonths(v.first_unpaid_premium, existing.first_unpaid_premium) : 1;

      // F.U.P. only ever moves forward; an older due-list F.U.P. leaves the stored one untouched.
      if (cmp > 0) {
        changes["policy.first_unpaid_premium"] = { old: existing.first_unpaid_premium, new: v.first_unpaid_premium };
        if (!sameValue(existing.first_unpaid_premium_source, v.first_unpaid_premium_source)) {
          changes["policy.first_unpaid_premium_source"] = { old: existing.first_unpaid_premium_source, new: v.first_unpaid_premium_source };
        }
      }
      // Due-list bookkeeping (latest LIC due information for the policy).
      const book: [keyof ExistingPolicy, unknown][] = [
        ["due_list_month", v.due_month],
        ["due_list_flag", v.flag],
        ["due_list_installments", v.installments_due],
        ["due_list_total_premium", v.total_premium],
      ];
      for (const [field, next] of book) {
        if (!sameValue(existing[field], next)) changes[`policy.${field}`] = { old: str(existing[field]), new: str(next) };
      }

      // Fill gaps only (e.g. a policy first created from a commission bill). Never overwrites a stored value.
      const fills: [keyof ExistingPolicy, unknown, string][] = [
        ["payment_mode", v.payment_mode, "mode"],
        ["date_of_commencement", v.date_of_commencement, "D.o.C"],
        ["plan_term_premium_term", v.plan_term, "plan/term"],
        ["plan_number", v.plan_number, "plan"],
        ["policy_term", v.policy_term, "term"],
        ["premium_amount", v.installment_premium, "premium"],
      ];
      const filled: string[] = [];
      for (const [field, next, label] of fills) {
        if ((existing[field] === null || existing[field] === undefined || existing[field] === "") && next !== null && next !== undefined) {
          changes[`policy.${field}`] = { old: null, new: str(next) };
          filled.push(label);
        }
      }
      if (filled.length) rec.notes.push(`Missing ${filled.join(", ")} will be filled from this due list.`);

      // Supporting comparisons — reported, never applied.
      if (existing.date_of_commencement && existing.date_of_commencement !== v.date_of_commencement) {
        rec.conflict_details.push(
          `D.o.C differs: stored ${existing.date_of_commencement}, due list ${v.date_of_commencement}. Confirm this is the same policy.`,
        );
      }
      if (!namesLookAlike(existing.policyholder_name, v.policyholder_name)) {
        rec.conflict_details.push(`Name differs: stored "${existing.policyholder_name}", due list "${v.policyholder_name}".`);
      }
      if (existing.payment_mode && existing.payment_mode !== v.payment_mode) {
        rec.notes.push(`Mode in due list is ${v.payment_mode}; stored ${existing.payment_mode}. Mode not changed.`);
      }
      if (existing.premium_amount !== null && Math.abs(Number(existing.premium_amount) - v.installment_premium) > 1) {
        rec.notes.push(`Installment premium in due list ₹${v.installment_premium}; stored premium ₹${existing.premium_amount}. Premium not changed.`);
      }

      rec.proposed_changes = changes;
      rec.action = Object.keys(changes).length ? "UPDATE" : "NONE";
      if (cmp > 0) {
        rec.classification = "FUP_CHANGED";
        rec.decision = "APPROVED";
      } else {
        rec.classification = filled.length ? "CHANGED" : "UNCHANGED";
        rec.decision = "APPROVED";
        if (cmp < 0) {
          rec.notes.push(
            `Due list F.U.P. ${monthToDisplay(v.first_unpaid_premium)} is earlier than stored ${monthToDisplay(existing.first_unpaid_premium)} (already updated, e.g. paid or marked by the customer). F.U.P. is never moved back — stored value kept.`,
          );
        }
      }
      if (rec.conflict_details.length) {
        rec.classification = "MANUAL_REVIEW";
        rec.decision = "PENDING";
      }
    }

    if (conflicted.has(row.rowNumber)) {
      rec.classification = "CONFLICT";
      rec.decision = "PENDING";
      rec.conflict_details.push(conflictText.get(row.rowNumber)!);
    }
    records.push(rec);
  }

  records.sort((a, b) => a.row_number - b.row_number);
  return { records, counts: counts(records) };
}

// ---------------------------------------------------------------------------
// Commission Bill
// ---------------------------------------------------------------------------
export function reconcileCommission(file: ParsedFile<CommissionValue>, snapshot: Snapshot) {
  const records: StagingRecord[] = file.rows.filter((r) => !r.value).map((r) => {
    const rec = invalidRecord(r);
    rec.agency_code = file.agencyCode;
    return rec;
  });
  // Same policy + same DueDt twice in one bill is a duplicate; different DueDt rows are arrears.
  const { primary, conflicted, duplicates, conflictText } = splitDuplicates(
    file.rows,
    (v) => `${v.agency_code}|${v.policy_number}|${v.due_date}`,
  );
  records.push(...duplicates);
  const creating = new Set<string>(); // unmatched policies already marked for creation in this bill
  // Latest DueDt per policy among rows that are not already stored.
  const latestDue = new Map<string, string>();
  for (const row of primary) {
    const v = row.value!;
    if (conflicted.has(row.rowNumber)) continue;
    if (snapshot.commissionKeys.has(`${v.agency_code}|${v.policy_number}|${v.due_date}|${file.reportingPeriod}|${file.batchLabel}`)) continue;
    const k = policyKey(v.agency_code, v.policy_number);
    if (!latestDue.has(k) || v.due_date > latestDue.get(k)!) latestDue.set(k, v.due_date);
  }

  for (const row of primary) {
    const v = row.value!;
    const rec = baseRecord(row, v.agency_code, v.policy_number);
    const existing = snapshot.policies.get(policyKey(v.agency_code, v.policy_number));
    const storedKey = `${v.agency_code}|${v.policy_number}|${v.due_date}|${file.reportingPeriod}|${file.batchLabel}`;

    if (snapshot.commissionKeys.has(storedKey)) {
      rec.classification = "DUPLICATE";
      rec.notes.push("Already recorded from an earlier upload of this commission batch.");
      records.push(rec);
      continue;
    }

    rec.action = "RECORD";
    rec.decision = "APPROVED";
    if (existing) {
      rec.matched_policy_id = existing.id;
      rec.matched_customer_id = existing.customer_id;
      rec.classification = "COMMISSION";
      if (!namesLookAlike(existing.policyholder_name, v.policyholder_name)) {
        rec.notes.push(`Name differs: stored "${existing.policyholder_name}", bill "${v.policyholder_name}".`);
      }
      // Commission paid for a DueDt means that installment is paid: F.U.P. moves to the next installment.
      // Only the latest DueDt of the policy in this bill carries the change (arrear rows are earlier months).
      const latest = latestDue.get(policyKey(v.agency_code, v.policy_number));
      if (latest === v.due_date) {
        const paidMonth = `${v.due_date.slice(0, 7)}-01`;
        const next = nextFupMonth(paidMonth, existing.payment_mode);
        if (!existing.payment_mode) {
          rec.notes.push(`Premium due ${formatDay(v.due_date)} is paid, but the policy has no payment mode — set the mode to update F.U.P.`);
        } else if (!next) {
          rec.notes.push(`${existing.payment_mode} policy — F.U.P. is not changed.`);
        } else if (!existing.first_unpaid_premium || compareMonths(next, existing.first_unpaid_premium) > 0) {
          rec.classification = "FUP_CHANGED";
          rec.proposed_changes = {
            "policy.first_unpaid_premium": { old: existing.first_unpaid_premium, new: next },
            "policy.first_unpaid_premium_source": {
              old: existing.first_unpaid_premium_source,
              new: `Commission bill: due ${formatDay(v.due_date)} paid`,
            },
          };
          rec.notes.push(
            `Premium due ${formatDay(v.due_date)} is paid (commission received). F.U.P. ${monthToDisplay(existing.first_unpaid_premium)} → ${monthToDisplay(next)} (${existing.payment_mode}).`,
          );
        } else {
          rec.notes.push(`Premium due ${formatDay(v.due_date)} is paid. Stored F.U.P. ${monthToDisplay(existing.first_unpaid_premium)} is already up to date.`);
        }
      }
    } else if (crossAgencyNote(snapshot, v.agency_code, v.policy_number)) {
      rec.classification = "UNMATCHED";
      rec.notes.push(crossAgencyNote(snapshot, v.agency_code, v.policy_number)!);
      rec.notes.push("Commission is recorded; the policy is not created automatically. Add it manually if needed.");
    } else {
      const key = policyKey(v.agency_code, v.policy_number);
      const plan = /^(\d{1,4})-/.exec(v.plan_term)?.[1] ?? null;
      // Policy data the bill provides; Risk Date equals the D.O.C. in LIC bills. Mode and F.U.P. come from the next due list.
      rec.normalized_values = {
        ...v,
        create_policy: !creating.has(key),
        date_of_commencement: v.risk_date,
        plan_number: plan,
        premium_amount: v.premium,
      };
      if (!creating.has(key)) {
        creating.add(key);
        rec.classification = "NEW_POLICY";
        rec.notes.push("Not in Policy Master — the policy will be added from this bill (name, plan, D.O.C. = Risk Date, premium). Mode and F.U.P. will be filled by the next Premium Due List.");
      } else {
        rec.classification = "COMMISSION";
        rec.notes.push("Arrear row for a policy added from this bill.");
      }
    }

    if (conflicted.has(row.rowNumber)) {
      rec.classification = "CONFLICT";
      rec.decision = "PENDING";
      rec.conflict_details.push(conflictText.get(row.rowNumber)!);
    }
    records.push(rec);
  }

  records.sort((a, b) => a.row_number - b.row_number);
  return { records, counts: counts(records) };
}

export function reconcile(file: ParsedFile<unknown>, snapshot: Snapshot) {
  switch (file.importType) {
    case "EXCEL_MASTER":
      return reconcileExcelMaster(file as ParsedFile<ExcelMasterValue>, snapshot);
    case "PREMIUM_DUE_LIST":
      return reconcileDueList(file as ParsedFile<DueListValue>, snapshot);
    case "COMMISSION_BILL":
      return reconcileCommission(file as ParsedFile<CommissionValue>, snapshot);
  }
}
