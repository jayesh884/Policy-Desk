import { cleanName, normalizeAgencyCode, parseAmount, parseDate, round2, toIsoDate } from "../utils/normalize.ts";
import type { CommissionValue, FileIssue, ParsedFile, ParsedRow } from "./types.ts";

/**
 * One annexure-A row of an LIC Agency Commission bill:
 *   S.No PH Name PolicyNo Pln/Tm DueDt RiskDate CBO Adj.Date Premium Commn.
 */
const ROW_RE =
  /^(\d{1,4})\s+(.+?)\s+(\d{6,12})\s+(\d{1,4}-\d{1,3})\s+(\d{2}\/\d{2}\/\d{4})\s+(\d{2}\/\d{2}\/\d{4})\s+([A-Z0-9]{1,8})\s+(\d{2}\/\d{2}\/\d{4})\s+(-?[\d,]+\.\d{2})\s+(-?[\d,]+\.\d{2})$/;

/** Starts with a serial number and contains a policy-number-like token followed by a plan-term. */
const ROW_START_RE = /^\d{1,4}\s+.*\b\d{6,12}\s+\d{1,4}-\d{1,3}\b/;

const COLUMN_NAMES = ["S.No", "PH Name", "PolicyNo", "Pln/Tm", "DueDt", "Risk Date", "CBO", "Adj.Date", "Premium", "Commn."] as const;

export function parseCommissionBillText(pages: { page: number; lines: string[] }[]): ParsedFile<CommissionValue> {
  const issues: FileIssue[] = [];
  const allText = pages.map((p) => p.lines.join("\n")).join("\n");

  if (!/Agency\s+Commission/i.test(allText)) {
    issues.push({ level: "error", message: "This does not look like an LIC Agency Commission bill." });
  }

  const agentLine = /Agent\s+Code\s*:\s*([A-Z0-9]+)/i.exec(allText);
  const agencyCode = agentLine ? normalizeAgencyCode(agentLine[1]) : null;
  if (!agencyCode) issues.push({ level: "error", message: "Agent code could not be found in the bill header." });

  // "Summary of Premium and Commission of 05/2026(2nd batch)" or footer "Batch : 2nd of 05/2026".
  const period =
    /Commission\s+of\s+(\d{1,2})\/(\d{4})\s*\(\s*(\d+(?:st|nd|rd|th))\s+batch\s*\)/i.exec(allText) ??
    null;
  const footer = /Batch\s*:\s*(\d+(?:st|nd|rd|th))\s+of\s+(\d{1,2})\/(\d{4})/i.exec(allText);
  let reportingPeriod: string | null = null;
  let batchLabel: string | null = null;
  if (period) {
    reportingPeriod = toIsoDate(Number(period[2]), Number(period[1]), 1);
    batchLabel = period[3].toLowerCase();
  } else if (footer) {
    reportingPeriod = toIsoDate(Number(footer[3]), Number(footer[2]), 1);
    batchLabel = footer[1].toLowerCase();
  }
  if (!reportingPeriod || !batchLabel) {
    issues.push({ level: "error", message: "Commission month and batch number could not be found." });
  }

  const processed = /Voucher\s+Processed\s+on\s+(\d{2}\/\d{2}\/\d{4})/i.exec(allText);
  const docId = /\|\s*[A-Z0-9]+\s*\|\s*[A-Z0-9]+\s*\|\s*(\d{10,20})\s*\)/i.exec(allText)?.[1] ?? null;

  const rows: ParsedRow<CommissionValue>[] = [];
  let seq = 0;
  for (const { page, lines } of pages) {
    for (const line of lines) {
      if (!ROW_START_RE.test(line)) continue;
      seq++;
      const m = ROW_RE.exec(line);
      if (!m) {
        rows.push({
          rowNumber: seq,
          source: { page, text: line },
          value: null,
          errors: ["Row could not be read reliably — please check it against the PDF"],
          warnings: [],
        });
        continue;
      }
      const [, sno, rawName, policyNo, plnTm, dueRaw, riskRaw, cbo, adjRaw, premRaw, comRaw] = m;
      const source: Record<string, string | number | null> = { page, text: line };
      [sno, rawName.trim(), policyNo, plnTm, dueRaw, riskRaw, cbo, adjRaw, premRaw, comRaw].forEach(
        (v, i) => (source[COLUMN_NAMES[i]] = v),
      );

      const errors: string[] = [];
      const name = cleanName(rawName);
      const dueDate = parseDate(dueRaw);
      const riskDate = parseDate(riskRaw);
      const adjDate = parseDate(adjRaw);
      const premium = parseAmount(premRaw);
      const commission = parseAmount(comRaw);
      if (!name) errors.push("PH Name is missing");
      if (!dueDate) errors.push(`DueDt "${dueRaw}" is not a valid date`);
      if (!riskDate) errors.push(`Risk Date "${riskRaw}" is not a valid date`);
      if (!adjDate) errors.push(`Adj.Date "${adjRaw}" is not a valid date`);
      if (premium === null) errors.push(`Premium "${premRaw}" is not a valid amount`);
      if (commission === null) errors.push(`Commission "${comRaw}" is not a valid amount`);

      rows.push({
        rowNumber: seq,
        source,
        value:
          errors.length === 0 && agencyCode
            ? {
                agency_code: agencyCode,
                policy_number: policyNo,
                policyholder_name: name!,
                plan_term: plnTm,
                due_date: dueDate!,
                risk_date: riskDate!,
                cbo,
                adjustment_date: adjDate!,
                premium: premium!,
                commission: commission!,
              }
            : null,
        errors,
        warnings: [],
      });
    }
  }

  // Cross-check with the annexure grand total.
  const grand = /Grand\s+Total\s+Premium\s*:\s*(-?[\d,]+\.\d{2})\s+Commission\s*:\s*(-?[\d,]+\.\d{2})/i.exec(allText);
  const premSum = round2(rows.reduce((a, r) => a + (parseAmount(r.source.Premium ?? null) ?? 0), 0));
  const comSum = round2(rows.reduce((a, r) => a + (parseAmount(r.source["Commn."] ?? null) ?? 0), 0));
  if (grand) {
    const gp = parseAmount(grand[1]);
    const gc = parseAmount(grand[2]);
    if ((gp !== null && Math.abs(gp - premSum) > 1) || (gc !== null && Math.abs(gc - comSum) > 1)) {
      issues.push({
        level: "warning",
        message: `Extracted rows total premium ₹${premSum.toLocaleString("en-IN")} / commission ₹${comSum.toLocaleString("en-IN")}, but the PDF grand total is ₹${grand[1]} / ₹${grand[2]}. Some rows may not have been read.`,
      });
    }
  } else if (rows.length) {
    issues.push({ level: "warning", message: "Annexure grand total not found; could not cross-check the number of rows." });
  }
  if (rows.length === 0) issues.push({ level: "error", message: "No commission rows were found in this PDF." });

  return {
    importType: "COMMISSION_BILL",
    agencyCode,
    reportingPeriod,
    batchLabel,
    sourceDocumentId: docId,
    rows,
    issues,
    meta: {
      pages: pages.length,
      processedOn: processed?.[1] ?? null,
      extractedPremium: premSum,
      extractedCommission: comSum,
      grandTotalPremium: grand?.[1] ?? null,
      grandTotalCommission: grand?.[2] ?? null,
    },
  };
}
