import { NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { requireAdminAction } from "@/lib/auth/admin";
import { writeAudit } from "@/lib/services/audit";
import { BACKUP_TABLES } from "@/lib/services/backup";
import { createServiceClient } from "@/lib/supabase/service";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_CELL = 32000; // Excel's limit is 32,767 characters per cell

function cell(v: unknown): string | number | boolean | null {
  if (v === null || v === undefined) return null;
  if (typeof v === "number" || typeof v === "boolean") return v;
  const s = typeof v === "object" ? JSON.stringify(v) : String(v);
  return s.length > MAX_CELL ? `${s.slice(0, MAX_CELL)}…` : s;
}

/**
 * Every table of the database as one Excel file (one sheet per table, every column).
 * A readable copy for checking data by eye; restoring uses the SQL / ZIP backup.
 * Login password hashes are not included.
 */
export async function GET() {
  let ctx;
  try {
    ctx = await requireAdminAction();
  } catch {
    return new NextResponse("Unauthorized", { status: 401 });
  }
  try {
    const svc = createServiceClient();
    const wb = new ExcelJS.Workbook();
    wb.creator = "Policy Desk";
    wb.created = new Date();
    const summary = wb.addWorksheet("Summary");
    summary.columns = [
      { header: "Table", key: "t", width: 32 },
      { header: "Rows", key: "n", width: 12 },
    ];
    summary.getRow(1).font = { bold: true };
    let total = 0;

    for (const { table, orderBy } of BACKUP_TABLES) {
      const rows: Record<string, unknown>[] = [];
      for (let from = 0; ; from += 1000) {
        const { data, error } = await svc.from(table).select("*").order(orderBy).range(from, from + 999);
        if (error) throw new Error(`${table}: ${error.message}`);
        rows.push(...((data ?? []) as Record<string, unknown>[]));
        if (!data || data.length < 1000) break;
      }
      summary.addRow({ t: table, n: rows.length });
      total += rows.length;

      const ws = wb.addWorksheet(table.slice(0, 31));
      const cols = [...new Set(rows.flatMap((r) => Object.keys(r)))];
      if (!cols.length) {
        ws.addRow(["(no rows)"]);
        continue;
      }
      ws.columns = cols.map((c) => ({ header: c, key: c, width: Math.min(40, Math.max(12, c.length + 2)) }));
      ws.getRow(1).font = { bold: true };
      ws.views = [{ state: "frozen", ySplit: 1 }];
      for (const r of rows) ws.addRow(Object.fromEntries(cols.map((c) => [c, cell(r[c])])));
    }
    summary.addRow({});
    summary.addRow({ t: "Total rows", n: total }).font = { bold: true };

    const buf = await wb.xlsx.writeBuffer();
    await writeAudit(ctx, "backup.excel_downloaded", null, null, { rows: total });
    const stamp = new Date().toISOString().slice(0, 10);
    return new NextResponse(Buffer.from(buf), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="policy-desk-all-data-${stamp}.xlsx"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (e) {
    return new NextResponse(`Excel export failed: ${(e as Error).message}`, { status: 500 });
  }
}
