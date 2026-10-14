import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parsePremiumDueListText } from "../lib/importers/premium-due-list.ts";
import { parseCommissionBillText } from "../lib/importers/commission-bill.ts";
import { parseExcelMasterRows } from "../lib/importers/excel-master.ts";
import {
  dueDateFromFup,
  excelSerialToIso,
  namesLookAlike,
  normalizeAgencyCode,
  normalizeMobile,
  parseMonth,
} from "../lib/utils/normalize.ts";

function pagesFrom(file: string) {
  const text = readFileSync(new URL(`./fixtures/${file}`, import.meta.url), "utf8");
  return text.split("=====PAGE=====").map((chunk, i) => ({
    page: i + 1,
    lines: chunk.split(/\r?\n/).map((l) => l.trim()).filter(Boolean),
  }));
}

test("premium due list: header, all 62 rows, totals cross-check", () => {
  const f = parsePremiumDueListText(pagesFrom("premdue-202606.txt"));
  assert.equal(f.agencyCode, "0247287J"); // footer typo LIC0247487J must be ignored
  assert.equal(f.reportingPeriod, "2026-06-01");
  assert.equal(f.rows.length, 62);
  assert.deepEqual(f.rows.filter((r) => !r.value).map((r) => r.errors), []);
  assert.deepEqual(f.issues, []);

  const r2 = f.rows[1].value!;
  assert.equal(r2.policy_number, "929891800");
  assert.equal(r2.first_unpaid_premium, "2026-01-01");
  assert.equal(r2.installments_due, 6);
  assert.equal(r2.payment_mode, "Monthly");

  // Name glued to D.o.C in extracted text.
  const r27 = f.rows[26].value!;
  assert.equal(r27.policyholder_name, "RAKESH CHUNILAL CHOUDHARY");
  assert.equal(r27.date_of_commencement, "2025-07-01");
  assert.equal(r27.flag, "FY");

  const r47 = f.rows[46].value!;
  assert.equal(r47.payment_mode, "Yearly");
  assert.equal(r47.installment_premium, 76011);
});

test("premium due list: inconsistent row goes to manual review", () => {
  const pages = pagesFrom("premdue-202606.txt");
  pages[0].lines = pages[0].lines.map((l) =>
    l.startsWith("2 929891800") ? "2 929891800 AMRUT DURGAJI MEENA 15/08/2021 921/25 Mly 01/2026 1544.00 6 0.00 9000 463.20" : l,
  );
  const f = parsePremiumDueListText(pages);
  assert.equal(f.rows[1].value, null);
  assert.match(f.rows[1].errors[0], /TotPrem/);
  assert.equal(f.issues.length, 1); // grand total no longer matches
});

test("commission bill: batch, arrear rows and totals", () => {
  const f = parseCommissionBillText(pagesFrom("cm-202605-2.txt"));
  assert.equal(f.agencyCode, "0247287J");
  assert.equal(f.reportingPeriod, "2026-05-01");
  assert.equal(f.batchLabel, "2nd");
  assert.equal(f.sourceDocumentId, "17805332392294");
  assert.equal(f.rows.length, 19);
  assert.ok(f.rows.every((r) => r.value));
  assert.deepEqual(f.issues, []);
  const amit = f.rows.filter((r) => r.value!.policy_number === "875477065");
  assert.deepEqual(amit.map((r) => r.value!.due_date), ["2026-04-07", "2026-05-07"]);
  assert.equal(f.rows[18].value!.policyholder_name, "PARTH VIJAYBHAI SUTHAR-LA");
  assert.equal(f.rows[16].value!.premium, 320871);
});

test("excel master: real header names, text and serial dates", () => {
  const rows = [
    ["SN", "Policy No.", "Name", "F.U.P.", "Sum Ass.", "Plan/T/PT", "D.O.C.", "Mode", "Premium", "Mobile No.", "Agency Code", "Address", "DOB"],
    [1, "875968841", "Daya Rajesh Suthar", "22/03/2026", 100000, "834/24/19", "22/02/2018", "Mly", 402, "9004076333", "0088487J", "Complex T.P", "19/01/2010"],
    [2, 874835340, "Vinodkumar F", 46218, 200000, "184/23/18", 41105, "HLY", 5352, 9925044024, "0088487J", "Opp Asha", "03/01/2012"],
    [3, "87483X340", "Bad Row", "15/07/2026", 1, "1/1/1", "15/07/2012", "ZZZ", 1, "", "0088487J", "", ""],
    [null, null, null, null, null, null, null, null, null, null, null, null, null],
  ];
  const f = parseExcelMasterRows(rows, "Sheet1");
  assert.deepEqual(f.issues, []);
  assert.equal(f.rows.length, 3);
  const a = f.rows[0].value!;
  assert.equal(a.first_unpaid_premium, "2026-03-01");
  assert.equal(a.plan_number, "834");
  assert.equal(a.premium_paying_term, 19);
  assert.equal(a.payment_mode, "Monthly");
  assert.equal(a.date_of_birth, "2010-01-19");
  const b = f.rows[1].value!;
  assert.equal(b.policy_number, "874835340");
  assert.equal(b.mobile_number, "9925044024");
  assert.equal(b.first_unpaid_premium, "2026-07-01");
  assert.equal(b.date_of_commencement, "2012-07-15");
  assert.equal(f.rows[2].value, null);
  assert.equal(f.rows[2].errors.length, 2);
});

test("normalizers", () => {
  assert.equal(normalizeAgencyCode("LIC0247287J"), "0247287J");
  assert.equal(normalizeAgencyCode("0088487J"), "0088487J");
  assert.equal(normalizeMobile("+91 98765 43210"), "9876543210");
  assert.equal(normalizeMobile("12345"), null);
  assert.equal(parseMonth("06/2026"), "2026-06-01");
  assert.equal(excelSerialToIso(45000), "2023-03-15");
  assert.equal(dueDateFromFup("2026-02-01", "2020-01-31"), "2026-02-28");
  assert.ok(namesLookAlike("VAISHNAV H", "H VAISHNAV"));
  assert.ok(namesLookAlike("VAMIKA VRJ", "VRJ VAMIKA"));
  assert.ok(!namesLookAlike("ANIL SUTHAR", "RAJESH JAGANATH SHARMA"));
});
