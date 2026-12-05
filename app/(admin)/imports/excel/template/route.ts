import { NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { requireAdminAction } from "@/lib/auth/admin";

export const dynamic = "force-dynamic";

const ROWS = 2000; // rows prepared with formats and dropdowns

/* Headers are spelled the way the Master Excel importer reads them ("*" is ignored). */
const COLS: { header: string; width: number; required?: boolean; kind?: "text" | "date" | "month" | "money" | "mode" | "agency"; hint: string; example: string }[] = [
  { header: "Policy No. *", width: 16, required: true, kind: "text", hint: "Required. LIC policy number. Must be unique: the same number twice is not allowed.", example: "123456789" },
  { header: "Name *", width: 28, required: true, kind: "text", hint: "Required. Policyholder name as on the policy.", example: "RAMESH KUMAR PATEL" },
  { header: "Agency Code *", width: 15, required: true, kind: "agency", hint: "Required. Pick from the list (your agency codes).", example: "0247287J" },
  { header: "F.U.P.", width: 13, kind: "month", hint: "First unpaid premium (month). dd/mm/yyyy or mm/yyyy. 99/99/9999 = no premium due.", example: "01/03/2027" },
  { header: "D.O.C.", width: 13, kind: "date", hint: "Date of commencement, dd/mm/yyyy.", example: "15/03/2019" },
  { header: "Mode", width: 10, kind: "mode", hint: "Pick: Mly, Qly, Hly, Yly, SSS or Sgl.", example: "Yly" },
  { header: "Premium", width: 12, kind: "money", hint: "Installment premium in rupees (numbers only).", example: "12500" },
  { header: "Sum Ass.", width: 13, kind: "money", hint: "Sum assured in rupees.", example: "500000" },
  { header: "Plan/T/PT", width: 13, kind: "text", hint: "Plan / term / premium paying term, e.g. 914/21/21.", example: "914/21/21" },
  { header: "Maturity Date", width: 14, kind: "date", hint: "dd/mm/yyyy. Left empty = D.O.C. + term.", example: "15/03/2040" },
  { header: "DOB", width: 13, kind: "date", hint: "Policyholder date of birth, dd/mm/yyyy. Same name + DOB = same customer.", example: "05/08/1985" },
  { header: "Mobile No.", width: 14, kind: "text", hint: "10-digit mobile number.", example: "9876543210" },
  { header: "Address", width: 40, kind: "text", hint: "Full address.", example: "12, Shanti Nagar, Vadodara" },
];

const col = (i: number) => String.fromCharCode(65 + i);

/** Blank Master Excel template: fill it and upload it on Imports → Master Excel. */
export async function GET() {
  let ctx;
  try {
    ctx = await requireAdminAction();
  } catch {
    return new NextResponse("Unauthorized", { status: 401 });
  }
  const { data: codes } = await ctx.supabase.from("agency_codes").select("code").order("code");
  const agency = (codes ?? []).map((c) => String(c.code)).filter(Boolean);

  const wb = new ExcelJS.Workbook();
  wb.creator = "Policy Desk";

  // Sheet 1 is the one the importer reads, so it holds only the header and the policies.
  const ws = wb.addWorksheet("Policies", { views: [{ state: "frozen", ySplit: 1 }] });
  ws.columns = COLS.map((c) => ({ header: c.header, width: c.width }));
  const head = ws.getRow(1);
  head.height = 22;
  COLS.forEach((c, i) => {
    const cell = head.getCell(i + 1);
    cell.font = { bold: true, color: { argb: c.required ? "FFFFFFFF" : "FF1F2937" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: c.required ? "FFDC2626" : "FFE5E7EB" } };
    cell.alignment = { vertical: "middle" };
    cell.note = c.hint;
  });

  // Range validations exist at runtime but are missing from exceljs' type definitions.
  const validations = (ws as unknown as { dataValidations: { add(range: string, v: ExcelJS.DataValidation): void } }).dataValidations;
  COLS.forEach((c, i) => {
    const range = `${col(i)}2:${col(i)}${ROWS + 1}`;
    const column = ws.getColumn(i + 1);
    if (c.kind === "text" || c.kind === "agency") column.numFmt = "@"; // keeps leading zeros (policy no., agency code, mobile)
    if (c.kind === "date" || c.kind === "month") column.numFmt = "dd/mm/yyyy";
    if (c.kind === "money") column.numFmt = "#,##0";

    if (i === 0) {
      validations.add(range, {
        type: "custom",
        allowBlank: false,
        formulae: [`COUNTIF($A$2:$A$${ROWS + 1},A2)=1`],
        showErrorMessage: true,
        errorStyle: "stop",
        errorTitle: "Duplicate Policy No.",
        error: "This policy number is already in the sheet. Each policy number can appear only once.",
      });
    }
    if (c.kind === "mode") {
      validations.add(range, {
        type: "list",
        allowBlank: true,
        formulae: ['"Mly,Qly,Hly,Yly,SSS,Sgl"'],
        showErrorMessage: true,
        errorTitle: "Mode",
        error: "Pick Mly, Qly, Hly, Yly, SSS or Sgl.",
      });
    }
    if (c.kind === "agency" && agency.length && agency.join(",").length < 250) {
      validations.add(range, {
        type: "list",
        allowBlank: false,
        formulae: [`"${agency.join(",")}"`],
        showErrorMessage: true,
        errorStyle: "warning",
        errorTitle: "Agency Code",
        error: "This is not one of your agency codes. Keep it only if it is a new code.",
      });
    }
    if (c.kind === "money") {
      validations.add(range, {
        type: "decimal",
        operator: "greaterThanOrEqual",
        allowBlank: true,
        formulae: [0],
        showErrorMessage: true,
        errorTitle: c.header,
        error: "Enter an amount in rupees (numbers only).",
      });
    }
  });

  // Sheet 2: how to fill it, with one example row (the importer never reads this sheet).
  const help = wb.addWorksheet("How to fill");
  help.columns = [
    { header: "Column", key: "c", width: 18 },
    { header: "Required?", key: "r", width: 11 },
    { header: "What to enter", key: "h", width: 80 },
    { header: "Example", key: "e", width: 26 },
  ];
  help.getRow(1).font = { bold: true };
  for (const c of COLS) {
    const r = help.addRow({ c: c.header.replace(" *", ""), r: c.required ? "Yes" : "No", h: c.hint, e: c.example });
    if (c.required) r.getCell(2).font = { bold: true, color: { argb: "FFDC2626" } };
  }
  help.addRow({});
  for (const line of [
    "Fill the first sheet (Policies), one policy per row. Do not rename or delete the header row.",
    "Red columns are required. Rows without a Policy No. are rejected.",
    "Policy No. + Agency Code identify a policy: an existing policy is updated, a new number creates a new policy.",
    "Empty cells never clear existing values, and an older F.U.P. never replaces a newer one.",
    "Upload the file on Imports → Master Excel. You review new policies and changes before anything is saved.",
    agency.length ? `Your agency codes: ${agency.join(", ")}` : "",
  ].filter(Boolean)) {
    help.addRow({ c: "•", h: line });
  }

  const buf = await wb.xlsx.writeBuffer();
  return new NextResponse(Buffer.from(buf), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="policy-desk-master-template.xlsx"',
      "Cache-Control": "no-store",
    },
  });
}
