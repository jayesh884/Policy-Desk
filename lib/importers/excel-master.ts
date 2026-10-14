import {
  cleanName,
  nameKey,
  normalizeAgencyCode,
  normalizeMobile,
  normalizeMode,
  normalizePolicyNumber,
  parseAmount,
  parseDate,
  parseMonth,
  parsePlanTerm,
} from "../utils/normalize.ts";
import type { ExcelMasterValue, FileIssue, ParsedFile, ParsedRow } from "./types.ts";

type Cell = string | number | boolean | null | undefined;

/** Canonical column -> accepted header spellings (compared after stripping non-alphanumerics). */
const COLUMNS = {
  policy_number: ["policyno", "policynumber", "polno", "policy"],
  name: ["name", "policyholdername", "nameofassured", "phname"],
  fup: ["fup", "firstunpaidpremium"],
  sum_assured: ["sumass", "sumassured", "sa"],
  plan: ["plantpt", "plantermppt", "plantermpt", "plntm", "plan", "planterm"],
  doc: ["doc", "dateofcommencement", "commencementdate"],
  mode: ["mode", "mod", "paymentmode"],
  premium: ["premium", "instprem", "premiumamount"],
  mobile: ["mobileno", "mobile", "mobilenumber", "mobno", "contactno"],
  agency_code: ["agencycode", "agentcode", "agcode", "agency"],
  address: ["address", "addr"],
  dob: ["dob", "dateofbirth", "birthdate"],
  maturity: ["maturitydate", "dom", "dateofmaturity", "maturity"],
} as const;

type ColumnKey = keyof typeof COLUMNS;

const NO_PREMIUM_DUE = /^\s*99\/99\/9999\s*$/;
export const NO_PREMIUM_DUE_STATUS = "No premium due";
const REQUIRED: ColumnKey[] = ["policy_number", "name", "agency_code"];
const EXPECTED: ColumnKey[] = ["fup", "sum_assured", "plan", "doc", "mode", "premium", "mobile", "address", "dob"];

const HEADER_LABELS: Record<ColumnKey, string> = {
  policy_number: "Policy No.",
  name: "Name",
  fup: "F.U.P.",
  sum_assured: "Sum Ass.",
  plan: "Plan/T/PT",
  doc: "D.O.C.",
  mode: "Mode",
  premium: "Premium",
  mobile: "Mobile No.",
  agency_code: "Agency Code",
  address: "Address",
  dob: "DOB",
  maturity: "Maturity Date",
};

function headerKey(cell: Cell): string {
  return String(cell ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
}

function findHeader(rows: Cell[][]): { index: number; map: Partial<Record<ColumnKey, number>> } | null {
  const limit = Math.min(rows.length, 20);
  for (let i = 0; i < limit; i++) {
    const keys = (rows[i] ?? []).map(headerKey);
    if (!keys.some((k) => (COLUMNS.policy_number as readonly string[]).includes(k))) continue;
    const map: Partial<Record<ColumnKey, number>> = {};
    for (const col of Object.keys(COLUMNS) as ColumnKey[]) {
      const idx = keys.findIndex((k) => (COLUMNS[col] as readonly string[]).includes(k));
      if (idx >= 0) map[col] = idx;
    }
    return { index: i, map };
  }
  return null;
}

function cellText(cell: Cell): string | null {
  if (cell === null || cell === undefined) return null;
  const s = String(cell).trim();
  return s.length ? s : null;
}

/**
 * Parses the Excel Master Report from a 2D array of raw cell values
 * (as produced by SheetJS `sheet_to_json(ws, { header: 1, raw: true })`).
 */
export function parseExcelMasterRows(rows: Cell[][], sheetName: string): ParsedFile<ExcelMasterValue> {
  const issues: FileIssue[] = [];
  const header = findHeader(rows);
  const result: ParsedFile<ExcelMasterValue> = {
    importType: "EXCEL_MASTER",
    agencyCode: null,
    reportingPeriod: null,
    batchLabel: null,
    sourceDocumentId: null,
    rows: [],
    issues,
    meta: { sheet: sheetName },
  };

  if (!header) {
    issues.push({ level: "error", message: `No header row containing "Policy No." was found in sheet "${sheetName}".` });
    return result;
  }
  const missingRequired = REQUIRED.filter((c) => header.map[c] === undefined);
  if (missingRequired.length) {
    issues.push({
      level: "error",
      message: `Required column(s) missing: ${missingRequired.map((c) => HEADER_LABELS[c]).join(", ")}.`,
    });
    return result;
  }
  const missingExpected = EXPECTED.filter((c) => header.map[c] === undefined);
  if (missingExpected.length) {
    issues.push({
      level: "warning",
      message: `Column(s) not found and will be left empty: ${missingExpected.map((c) => HEADER_LABELS[c]).join(", ")}.`,
    });
  }

  const get = (row: Cell[], col: ColumnKey): Cell => {
    const idx = header.map[col];
    return idx === undefined ? null : row[idx];
  };

  const agencyCodes = new Set<string>();

  for (let i = header.index + 1; i < rows.length; i++) {
    const row = rows[i] ?? [];
    if (row.every((c) => cellText(c as Cell) === null)) continue; // blank line

    const source: Record<string, string | number | null> = {};
    for (const col of Object.keys(COLUMNS) as ColumnKey[]) {
      const v = get(row, col);
      source[HEADER_LABELS[col]] = v === undefined || v === null || typeof v === "boolean" ? (v === true ? "TRUE" : v === false ? "FALSE" : null) : v;
    }

    const errors: string[] = [];
    const warnings: string[] = [];

    const policyRaw = get(row, "policy_number");
    const policyNumber = normalizePolicyNumber(policyRaw);
    if (!policyNumber) errors.push(policyRaw == null || policyRaw === "" ? "Policy No. is missing" : `Policy No. "${policyRaw}" is not a valid number`);

    const agencyRaw = get(row, "agency_code");
    const agencyCode = normalizeAgencyCode(agencyRaw);
    if (!agencyCode) errors.push(agencyRaw == null || agencyRaw === "" ? "Agency Code is missing" : `Agency Code "${agencyRaw}" is not valid`);

    const name = cleanName(get(row, "name"));
    if (!name) errors.push("Name is missing");

    // Skip footer/total rows that have neither a policy number nor a name.
    if (!policyNumber && !name && !agencyCode) continue;

    const optionalDate = (col: ColumnKey, label: string): string | null => {
      const raw = get(row, col);
      if (cellText(raw) === null) return null;
      const iso = parseDate(raw);
      if (!iso) errors.push(`${label} "${raw}" is not a valid date (expected dd/mm/yyyy)`);
      return iso;
    };

    const fupRaw = get(row, "fup");
    let fup: string | null = null;
    let status: string | null = null;
    if (NO_PREMIUM_DUE.test(String(fupRaw ?? ""))) {
      // LIC convention: single premium, fully paid or matured — no further premium.
      status = NO_PREMIUM_DUE_STATUS;
      warnings.push("F.U.P. is 99/99/9999 (no further premium payable); stored as “No premium due”");
    } else if (cellText(fupRaw) !== null) {
      fup = parseMonth(fupRaw);
      if (!fup) errors.push(`F.U.P. "${fupRaw}" is not a valid date`);
    } else {
      warnings.push("F.U.P. is empty");
    }

    const doc = optionalDate("doc", "D.O.C.");
    const dob = optionalDate("dob", "DOB");
    const maturity = optionalDate("maturity", "Maturity Date");
    if (dob && doc && dob > doc) warnings.push("DOB is after the date of commencement");

    const numeric = (col: ColumnKey, label: string): number | null => {
      const raw = get(row, col);
      if (cellText(raw) === null) return null;
      const n = parseAmount(raw);
      if (n === null || n < 0) errors.push(`${label} "${raw}" is not a valid amount`);
      return n;
    };
    const sumAssured = numeric("sum_assured", "Sum Ass.");
    const premium = numeric("premium", "Premium");

    const modeRaw = get(row, "mode");
    let mode = null;
    if (cellText(modeRaw) !== null) {
      mode = normalizeMode(modeRaw);
      if (!mode) errors.push(`Mode "${modeRaw}" is not recognised (expected Mly, Qly, Hly, Yly, SSS or Sgl)`);
    }

    const planRaw = cellText(get(row, "plan"));
    const plan = planRaw ? parsePlanTerm(planRaw) : null;
    if (planRaw && !plan) warnings.push(`Plan/T/PT "${planRaw}" is not in the usual plan/term/ppt form; stored as-is`);

    const mobileRaw = get(row, "mobile");
    const mobile = normalizeMobile(mobileRaw);
    if (cellText(mobileRaw) !== null && !mobile) warnings.push(`Mobile No. "${mobileRaw}" is not a valid 10-digit number and will be ignored`);

    if (agencyCode) agencyCodes.add(agencyCode);

    const value: ExcelMasterValue | null =
      errors.length === 0 && policyNumber && agencyCode && name
        ? {
            agency_code: agencyCode,
            policy_number: policyNumber,
            policyholder_name: name,
            name_key: nameKey(name),
            first_unpaid_premium: fup,
            first_unpaid_premium_source: cellText(fupRaw),
            sum_assured: sumAssured,
            plan_term_premium_term: plan?.raw ?? planRaw,
            plan_number: plan?.plan ?? null,
            policy_term: plan?.term ?? null,
            premium_paying_term: plan?.ppt ?? null,
            date_of_commencement: doc,
            payment_mode: mode,
            premium_amount: premium,
            mobile_number: mobile,
            address: cleanName(get(row, "address")),
            date_of_birth: dob,
            maturity_date: maturity,
            policy_status: status,
          }
        : null;

    result.rows.push({ rowNumber: i + 1, source, value, errors, warnings } satisfies ParsedRow<ExcelMasterValue>);
  }

  if (result.rows.length === 0) issues.push({ level: "error", message: "The sheet contains no policy rows." });
  if (agencyCodes.size === 1) result.agencyCode = [...agencyCodes][0];
  result.meta.agencyCodes = [...agencyCodes].join(", ");
  return result;
}

/** Reads the first worksheet that contains a "Policy No." header. Server-only (uses SheetJS). */
export async function parseExcelMasterFile(buffer: ArrayBuffer, filename: string): Promise<ParsedFile<ExcelMasterValue>> {
  const XLSX = await import("xlsx");
  const isCsv = filename.toLowerCase().endsWith(".csv");
  const wb = isCsv
    ? XLSX.read(new TextDecoder().decode(buffer), { type: "string", raw: true })
    : XLSX.read(new Uint8Array(buffer), { type: "array", cellDates: false, dense: true });

  let fallback: ParsedFile<ExcelMasterValue> | null = null;
  for (const sheetName of wb.SheetNames) {
    const ws = wb.Sheets[sheetName];
    const rows = XLSX.utils.sheet_to_json<Cell[]>(ws, { header: 1, raw: true, defval: null, blankrows: false });
    const parsed = parseExcelMasterRows(rows, sheetName);
    if (!parsed.issues.some((i) => i.level === "error")) return parsed;
    fallback ??= parsed;
  }
  return (
    fallback ?? {
      importType: "EXCEL_MASTER",
      agencyCode: null,
      reportingPeriod: null,
      batchLabel: null,
      sourceDocumentId: null,
      rows: [],
      issues: [{ level: "error", message: "The workbook has no worksheets." }],
      meta: {},
    }
  );
}
