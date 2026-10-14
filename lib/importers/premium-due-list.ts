import {
  cleanName,
  nameKey,
  normalizeAgencyCode,
  normalizeMode,
  parseAmount,
  parseDate,
  parseMonth,
  parsePlanTerm,
  round2,
  toIsoDate,
} from "../utils/normalize.ts";
import type { DueListValue, FileIssue, ParsedFile, ParsedRow } from "./types.ts";

/**
 * One data row of the LIC "Premium Due List For The Agent ..." report:
 *   S.No PolicyNo Name D.o.C Pln/Tm Mod FUP [Flg] InstPrem Due GST TotPrem EstCom
 * The name can run into the D.o.C column in extracted text ("CHOUDHARY01/07/2025"),
 * so no whitespace is required between them.
 */
const ROW_RE =
  /^(\d{1,4})\s+(\d{6,12})\s+(.+?)\s*(\d{2}\/\d{2}\/\d{4})\s+(\d{1,4}\/\d{1,3})\s+([A-Za-z]{1,6})\s+(\d{1,2}\/\d{4})\s+(?:([A-Z]{2})\s+)?(-?[\d,]+(?:\.\d+)?)\s+(\d{1,3})\s+(-?[\d,]+(?:\.\d+)?)\s+(-?[\d,]+(?:\.\d+)?)\s+(-?[\d,]+(?:\.\d+)?)$/;

/** A line that starts like a data row (serial + policy number) but may not match fully. */
const ROW_START_RE = /^(\d{1,4})\s+(\d{6,12})\s+\S/;

const KNOWN_FLAGS: Record<string, string> = {
  FY: "First year premium",
  ST: "2nd / 3rd year premium",
  LP: "Last premium",
  MT: "Matures after this due",
};

const COLUMN_NAMES = [
  "S.No", "PolicyNo", "Name of Assured", "D.o.C", "Pln/Tm", "Mod", "FUP", "Flg",
  "InstPrem", "Due", "GST", "TotPrem", "EstCom",
] as const;

export function parsePremiumDueListText(pages: { page: number; lines: string[] }[]): ParsedFile<DueListValue> {
  const issues: FileIssue[] = [];
  const allText = pages.map((p) => p.lines.join("\n")).join("\n");

  // Header: "Premium Due List For The Agent LIC0247287J For 06/2026"
  const title = /Premium\s+Due\s+List\s+For\s+The\s+Agent\s+([A-Z0-9]+)\s+For\s+(\d{1,2})\/(\d{4})/i.exec(allText);
  const agentLine = /Agent\s+Code\s*:\s*([A-Z0-9]+)/i.exec(allText);
  const branch = /Branch\s+Code\s*:\s*([A-Z0-9]+)/i.exec(allText);

  const titleCode = title ? normalizeAgencyCode(title[1]) : null;
  const headerCode = agentLine ? normalizeAgencyCode(agentLine[1]) : null;
  const agencyCode = headerCode ?? titleCode;
  if (!agencyCode) issues.push({ level: "error", message: "Agent code could not be found in the document header." });
  if (titleCode && headerCode && titleCode !== headerCode) {
    issues.push({ level: "error", message: `Agent code in header (${headerCode}) does not match the title (${titleCode}).` });
  }
  const reportingPeriod = title ? toIsoDate(Number(title[3]), Number(title[2]), 1) : null;
  if (!reportingPeriod) issues.push({ level: "error", message: "Due month could not be found in the document title." });

  if (!/Premium\s+Due\s+List/i.test(allText)) {
    issues.push({ level: "error", message: "This does not look like an LIC Premium Due List." });
  }

  const rows: ParsedRow<DueListValue>[] = [];
  let rowSeq = 0;
  for (const { page, lines } of pages) {
    for (const line of lines) {
      if (!ROW_START_RE.test(line)) continue;
      rowSeq++;
      const m = ROW_RE.exec(line);
      const errors: string[] = [];
      const warnings: string[] = [];

      if (!m) {
        rows.push({
          rowNumber: rowSeq,
          source: { page, text: line },
          value: null,
          errors: ["Row could not be read reliably — please check it against the PDF"],
          warnings,
        });
        continue;
      }

      const [, sno, policyNo, rawName, docRaw, plnTm, modRaw, fupRaw, flagRaw, instRaw, dueRaw, gstRaw, totRaw, comRaw] = m;
      const source: Record<string, string | number | null> = { page, text: line };
      [sno, policyNo, rawName.trim(), docRaw, plnTm, modRaw, fupRaw, flagRaw ?? null, instRaw, dueRaw, gstRaw, totRaw, comRaw]
        .forEach((v, i) => (source[COLUMN_NAMES[i]] = v));

      const name = cleanName(rawName);
      const doc = parseDate(docRaw);
      const fup = parseMonth(fupRaw);
      const mode = normalizeMode(modRaw);
      const plan = parsePlanTerm(plnTm);
      const inst = parseAmount(instRaw);
      const due = Number(dueRaw);
      const gst = parseAmount(gstRaw);
      const tot = parseAmount(totRaw);
      const com = parseAmount(comRaw);

      if (!name) errors.push("Name of Assured is missing");
      if (!doc) errors.push(`D.o.C "${docRaw}" is not a valid date`);
      if (!fup) errors.push(`FUP "${fupRaw}" is not a valid month`);
      if (!mode) errors.push(`Mode "${modRaw}" is not recognised`);
      if (!plan) errors.push(`Pln/Tm "${plnTm}" is not valid`);
      if (inst === null || tot === null || gst === null || com === null) errors.push("One or more amounts could not be read");
      if (!Number.isInteger(due) || due < 1) errors.push(`Due count "${dueRaw}" is not valid`);
      if (flagRaw && !KNOWN_FLAGS[flagRaw]) warnings.push(`Unknown flag "${flagRaw}"`);

      // Internal consistency: TotPrem = InstPrem × Due + GST (allow ₹1 rounding).
      if (inst !== null && tot !== null && gst !== null && Number.isInteger(due)) {
        const expected = round2(inst * due + gst);
        if (Math.abs(expected - tot) > 1) {
          errors.push(`TotPrem ${tot} does not equal InstPrem ${inst} × Due ${due} + GST ${gst} — extraction may be wrong`);
        }
      }
      if (fup && reportingPeriod && fup > reportingPeriod) {
        errors.push(`FUP ${fupRaw} is after the due month of this list — please verify`);
      }

      rows.push({
        rowNumber: rowSeq,
        source,
        value:
          errors.length === 0 && agencyCode && reportingPeriod
            ? {
                agency_code: agencyCode,
                policy_number: policyNo,
                policyholder_name: name!,
                name_key: nameKey(name!),
                date_of_commencement: doc!,
                plan_term: plnTm,
                plan_number: plan!.plan,
                policy_term: plan!.term,
                payment_mode: mode!,
                payment_mode_source: modRaw,
                first_unpaid_premium: fup!,
                first_unpaid_premium_source: fupRaw,
                flag: flagRaw ?? null,
                installment_premium: inst!,
                installments_due: due,
                gst: gst!,
                total_premium: tot!,
                estimated_commission: com!,
                due_month: reportingPeriod,
              }
            : null,
        errors,
        warnings,
      });
    }
  }

  // Whole-file check against the printed grand total so missed rows are noticed.
  const grand = /Grand\s+Total\s+Premium\s*:\s*([\d,]+(?:\.\d+)?)/i.exec(allText);
  const sum = round2(rows.reduce((acc, r) => acc + (parseAmount(r.source.TotPrem ?? null) ?? 0), 0));
  if (grand) {
    const expected = parseAmount(grand[1]);
    if (expected !== null && Math.abs(expected - sum) > 1) {
      issues.push({
        level: "warning",
        message: `Extracted rows total ₹${sum.toLocaleString("en-IN")} but the PDF grand total is ₹${expected.toLocaleString("en-IN")}. Some rows may not have been read.`,
      });
    }
  } else if (rows.length) {
    issues.push({ level: "warning", message: "Grand total line not found; could not cross-check the number of rows." });
  }
  if (rows.length === 0) issues.push({ level: "error", message: "No policy rows were found in this PDF." });

  return {
    importType: "PREMIUM_DUE_LIST",
    agencyCode,
    reportingPeriod,
    batchLabel: null,
    sourceDocumentId: /\|\s*(\d{10,20})\s*\|/.exec(allText)?.[1] ?? null,
    rows,
    issues,
    meta: { branch: branch?.[1] ?? null, pages: pages.length, extractedTotal: sum, grandTotal: grand?.[1] ?? null },
  };
}

export const DUE_LIST_FLAGS = KNOWN_FLAGS;
