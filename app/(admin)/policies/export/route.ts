import { NextResponse, type NextRequest } from "next/server";
import { requireAdminAction } from "@/lib/auth/admin";
import { applyPolicyFilters, describePolicyFilters, matchesStatus, pickPolicyFilters } from "@/lib/services/policy-filters";
import { policiesPdf, type ExportPolicyRow } from "@/lib/services/pdf-export";
import { writeAudit } from "@/lib/services/audit";
import { formatDate, formatMonth } from "@/lib/utils/format";
import { dueDateFromFup } from "@/lib/utils/normalize";
import { planName } from "@/lib/lic-plans";
import { policyStatus, statusText } from "@/lib/utils/policy-status";

const COLUMNS =
  "policy_number, agency_code, policyholder_name, plan_term_premium_term, plan_number, premium_paying_term, sum_assured, premium_amount, payment_mode, date_of_commencement, first_unpaid_premium, maturity_date, policy_status, customers(full_name, mobile_number, date_of_birth, address)";

type Row = ExportPolicyRow & { customers: { full_name: string; mobile_number: string | null; date_of_birth: string | null; address: string | null } | null };

/** Exports the Policy Master with the same filters as the page: ?format=xlsx|pdf&q=&mode=&fup=&agency=&linked=&sort= */
export async function GET(req: NextRequest) {
  let ctx;
  try {
    ctx = await requireAdminAction();
  } catch {
    return new NextResponse("Unauthorized", { status: 401 });
  }
  const sp = Object.fromEntries(req.nextUrl.searchParams) as Record<string, string>;
  const format = sp.format === "pdf" ? "pdf" : "xlsx";
  const filters = pickPolicyFilters(sp);

  // Fetch every matching row (PostgREST returns at most 1000 per request).
  const rows: Row[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await applyPolicyFilters(ctx.supabase.from("policies").select(COLUMNS), filters).range(from, from + 999);
    if (error) return new NextResponse(`Export failed: ${error.message}`, { status: 500 });
    rows.push(...((data ?? []) as unknown as Row[]).map((r) => ({ ...r, mobile: r.customers?.mobile_number ?? null })));
    if (!data || data.length < 1000) break;
  }

  if (filters.status) {
    const kept = rows.filter((r) => matchesStatus(r, filters.status));
    rows.length = 0;
    rows.push(...kept);
  }
  const filterText = describePolicyFilters(filters);
  const stamp = new Date().toISOString().slice(0, 10);
  await writeAudit(ctx, "policies.exported", null, null, { format, rows: rows.length, filters: filterText });

  if (format === "pdf") {
    const pdf = policiesPdf(rows, "Policy Master", filterText);
    return new NextResponse(Buffer.from(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="policies-${stamp}.pdf"`,
        "Cache-Control": "no-store",
      },
    });
  }

  const XLSX = await import("xlsx");
  const sheetRows = rows.map((p, i) => ({
    "S.No": i + 1,
    "Policy No.": p.policy_number,
    "Agency Code": p.agency_code,
    Name: p.policyholder_name,
    Customer: p.customers?.full_name ?? "",
    "Mobile No.": p.customers?.mobile_number ?? "",
    DOB: p.customers?.date_of_birth ? formatDate(p.customers.date_of_birth) : "",
    "Plan/T/PT": p.plan_term_premium_term ?? "",
    "Plan name": planName(p) ?? "",
    "D.O.C.": p.date_of_commencement ? formatDate(p.date_of_commencement) : "",
    Mode: p.payment_mode ?? "",
    Premium: p.premium_amount === null ? "" : Number(p.premium_amount),
    "Sum Ass.": p.sum_assured === null ? "" : Number(p.sum_assured),
    "F.U.P.": p.policy_status === "No premium due" && !p.first_unpaid_premium ? "No premium due" : p.first_unpaid_premium ? formatMonth(p.first_unpaid_premium) : "",
    "Next due date": p.first_unpaid_premium ? formatDate(dueDateFromFup(p.first_unpaid_premium, p.date_of_commencement)) : "",
    "Maturity Date": p.maturity_date ? formatDate(p.maturity_date) : "",
    Status: statusText(policyStatus(p)).label,
    Address: p.customers?.address ?? "",
  }));
  const ws = XLSX.utils.json_to_sheet(sheetRows);
  ws["!cols"] = [6, 12, 11, 30, 28, 13, 11, 12, 24, 11, 11, 10, 12, 14, 13, 13, 16, 50].map((wch) => ({ wch }));
  if (sheetRows.length) ws["!autofilter"] = { ref: ws["!ref"]! };
  const info = XLSX.utils.aoa_to_sheet([
    ["Policy Master export"],
    ["Filters", filterText],
    ["Rows", rows.length],
    ["Generated", new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })],
  ]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Policies");
  XLSX.utils.book_append_sheet(wb, info, "Export info");
  const buf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
  return new NextResponse(new Uint8Array(buf), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="policies-${stamp}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
