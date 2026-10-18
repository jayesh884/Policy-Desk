import { NextResponse, type NextRequest } from "next/server";
import { requireAdminAction } from "@/lib/auth/admin";
import { writeAudit } from "@/lib/services/audit";
import { loadDashboard } from "@/lib/services/dashboard-data";
import { parseRange } from "@/lib/services/dashboard-range";
import { addCards, addTable, newWorkbook, titleBand, workbookResponse, type Tone } from "@/lib/services/excel";
import { BATCH_STATUS, IMPORT_TYPE_LABEL } from "@/lib/constants";
import { addMonths, formatDate, formatDateTime, formatMonth } from "@/lib/utils/format";
import { dueDateFromFup } from "@/lib/utils/normalize";
import { displayFieldValue } from "@/lib/utils/display";
import { statusText, type PolicyStatus, type PolicyStatusCode } from "@/lib/utils/policy-status";
import type { Birthday } from "@/components/dashboard/birthdays-card";

const STATUS_TONE_XL: Record<string, Tone> = {
  INFORCE: "emerald",
  GRACE: "amber",
  LAPSED: "yellow",
  PAID_UP: "amber",
  CLOSED: "slate",
  FULLY_PAID: "emerald",
  MATURED: "violet",
  UNKNOWN: "slate",
  SURRENDERED: "red",
  FP_CHEQUE_DISHONOUR: "red",
  DEATH_CLAIM: "red",
  MARKED_CLOSED: "red",
};

/** The dashboard as a styled Excel workbook: ?from=&to= (optional) like the dashboard filter. */
export async function GET(req: NextRequest) {
  let ctx;
  try {
    ctx = await requireAdminAction();
  } catch {
    return new NextResponse("Unauthorized", { status: 401 });
  }
  const range = parseRange(Object.fromEntries(req.nextUrl.searchParams));
  const d = await loadDashboard(ctx.supabase, range, true);
  const s = d.stats;
  const period = d.periodLabel ? `Period ${d.periodLabel}` : "Current position (no date filter)";
  await writeAudit(ctx, "dashboard.exported", null, null, { period });

  const wb = newWorkbook();

  /* ── Sheet 1: the dashboard ── */
  const ws = wb.addWorksheet("Dashboard", { properties: { tabColor: { argb: "FF4F46E5" } }, views: [{ showGridLines: false }] });
  let r = titleBand(ws, "Dashboard", period, 8);
  const lastComm = s?.commission_by_month.at(-1);
  r = addCards(ws, r, [
    { label: range ? "Customers (new policies)" : "Customers", value: s?.total_customers, tone: "indigo" },
    { label: range ? "Policies started" : "Policies", value: s?.total_policies, hint: s?.unlinked_policies ? `${s.unlinked_policies} not linked to a customer` : "", tone: "indigo" },
    {
      label: range ? "Premiums due in period" : "Due this month",
      value: s?.due_this_month,
      hint: s ? (range ? `${s.due_next_month} overdue from before` : `${s.due_next_month} next month`) : "",
      tone: "amber",
    },
    {
      label: "Needs follow-up",
      value: d.attention,
      hint: `${d.statusCounts.GRACE ?? 0} grace · ${d.statusCounts.LAPSED ?? 0} lapsed · ${d.statusCounts.PAID_UP ?? 0} paid-up`,
      tone: "red",
    },
    { label: range ? "F.U.P. updates in period" : "F.U.P. updates · 30 days", value: s?.fup_updates_30d, tone: "emerald" },
    { label: range ? "Imports in period" : "Pending imports", value: s?.imports_awaiting, hint: range ? "Files uploaded" : "Awaiting approval", tone: "sky" },
    { label: range ? "Annualised premium (new)" : "Annualised premium", value: s?.annualized_premium, hint: "per year", tone: "indigo", money: true },
    {
      label: range ? "Commission in period" : "Commission (latest bill)",
      value: d.commissionTotal ?? lastComm?.commission ?? null,
      hint: range ? `${s?.commission_by_month.length ?? 0} bill month(s)` : lastComm ? formatMonth(`${lastComm.month}-01`) : "No bills yet",
      tone: "violet",
      money: true,
    },
  ]);

  const head = (text: string, row: number) => {
    const c = ws.getCell(row, 1);
    c.value = text;
    c.font = { bold: true, size: 12.5, color: { argb: "FF0F172A" } };
    return row + 1;
  };
  r = head(`Policy status (LIC rules)${range ? " · policies started in period" : ""}`, r);
  const codes: PolicyStatusCode[] = ["INFORCE", "GRACE", "LAPSED", "PAID_UP", "CLOSED", "FULLY_PAID", "MATURED", "UNKNOWN"];
  r = addCards(
    ws,
    r,
    codes.map((code) => ({ label: statusText({ code } as PolicyStatus).label, value: d.statusCounts[code] ?? 0, tone: STATUS_TONE_XL[code] })),
  );
  r = head("Marked by you", r);
  const marked: PolicyStatusCode[] = ["SURRENDERED", "FP_CHEQUE_DISHONOUR", "DEATH_CLAIM", "MARKED_CLOSED"];
  r = addCards(
    ws,
    r,
    marked.map((code) => ({ label: code === "MARKED_CLOSED" ? "Closed (marked)" : statusText({ code } as PolicyStatus).label, value: d.statusCounts[code] ?? 0, tone: "red" as Tone })),
  );

  const cur = d.month.slice(0, 7);
  r = addTable(
    ws,
    r,
    [{ header: "F.U.P. month", width: 16 }, { header: "Policies", kind: "int" }, { header: "", width: 4 }, { header: "Payment mode", width: 16 }, { header: "Policies", kind: "int" }],
    Array.from({ length: Math.max(s?.fup_by_month.length ?? 0, s?.mode_breakdown.length ?? 0) }, (_, i) => {
      const f = s?.fup_by_month[i];
      const m = s?.mode_breakdown[i];
      return [f ? formatMonth(`${f.month}-01`) : null, f?.count ?? null, null, m?.mode ?? null, m?.count ?? null];
    }),
    {
      caption: "Policies by F.U.P. month  ·  Payment modes",
      filter: false,
      rowTone: (i) => {
        const f = s?.fup_by_month[i];
        return f ? (f.month < cur ? "red" : f.month === cur ? "amber" : undefined) : undefined;
      },
    },
  );
  addTable(
    ws,
    r,
    [{ header: "Bill month", width: 16 }, { header: "Premium", kind: "money" }, { header: "", width: 4 }, { header: "Commission", kind: "money", width: 16 }],
    (s?.commission_by_month ?? []).map((c) => [formatMonth(`${c.month}-01`), c.premium, null, c.commission]),
    { caption: range ? "Commission in period" : "Commission trend (last 12 months)", filter: false },
  );

  /* ── Lists, one sheet each (complete, not just the first rows) ── */
  const list = (name: string, title: string, sub: string, columns: Parameters<typeof addTable>[2], rows: Parameters<typeof addTable>[3], tone?: (i: number) => Tone | undefined) => {
    const sh = wb.addWorksheet(name);
    const start = titleBand(sh, title, `${sub} · ${period}`, columns.length);
    addTable(sh, start, columns, rows, { freeze: true, rowTone: tone, caption: `${rows.length} row${rows.length === 1 ? "" : "s"}` });
  };

  const dues = d.dueList;
  list(
    "Premium dues",
    "Upcoming premium dues",
    d.periodLabel ? `Due ${d.periodLabel}` : `F.U.P. ${formatMonth(d.month)} – ${formatMonth(addMonths(d.month, 1))}`,
    [
      { header: "Policy No.", width: 13 },
      { header: "Policyholder", width: 30 },
      { header: "Mobile", width: 13 },
      { header: "Mode", width: 12 },
      { header: "Premium", kind: "money" },
      { header: "F.U.P.", width: 10 },
      { header: "Due date", width: 12 },
    ],
    dues.map((p) => [
      p.policy_number,
      p.policyholder_name,
      (p.customers as unknown as { mobile_number: string | null } | null)?.mobile_number ?? "",
      p.payment_mode ?? "",
      p.premium_amount === null ? null : Number(p.premium_amount),
      formatMonth(p.first_unpaid_premium),
      formatDate(dueDateFromFup(p.first_unpaid_premium, p.date_of_commencement)),
    ]),
    (i) => (dues[i].first_unpaid_premium && dues[i].first_unpaid_premium! < d.month ? "red" : dues[i].first_unpaid_premium === d.month ? "amber" : undefined),
  );

  const benefitCols = [
    { header: "Date", width: 12 },
    { header: "Customer", width: 30 },
    { header: "Policy No.", width: 13 },
    { header: "Installment", kind: "int" as const },
    { header: "Mobile", width: 13 },
    { header: "Amount", kind: "money" as const, width: 14 },
  ];
  list(
    "Survival benefits",
    "Upcoming survival benefits",
    d.benefitWhen,
    benefitCols,
    d.upcomingSb.map((b) => [formatDate(b.date), b.customer_name ?? b.policyholder_name, b.policy_number, b.installment_no, b.mobile ?? "", b.amount]),
  );
  list(
    "Maturities",
    "Upcoming maturities",
    d.benefitWhen,
    benefitCols.filter((c) => c.header !== "Installment"),
    d.upcomingMat.map((b) => [formatDate(b.date), b.customer_name ?? b.policyholder_name, b.policy_number, b.mobile ?? "", b.amount]),
  );
  list(
    "Birthdays",
    "Upcoming birthdays",
    "Next 30 days",
    [
      { header: "Customer", width: 30 },
      { header: "Birthday", width: 12 },
      { header: "Turning", kind: "int" },
      { header: "Days left", kind: "int" },
      { header: "Mobile", width: 13 },
    ],
    (d.birthdays as Birthday[]).map((b) => [b.full_name, formatDate(b.next_birthday), b.turning, b.days_left, b.mobile_number ?? ""]),
  );
  list(
    "Customer self-updates",
    "Premiums marked paid by customers",
    d.periodLabel ? `Marked ${d.periodLabel}` : "Last 30 days",
    [
      { header: "Customer", width: 30 },
      { header: "Policy No.", width: 13 },
      { header: "From F.U.P.", width: 12 },
      { header: "To F.U.P.", width: 12 },
      { header: "Status", width: 12 },
      { header: "Payment date", width: 13 },
      { header: "Marked at", width: 20 },
    ],
    d.selfUpdates.map((x) => [
      (x.customers as unknown as { full_name: string } | null)?.full_name ?? "",
      (x.policies as unknown as { policy_number: string } | null)?.policy_number ?? "",
      formatMonth(x.from_fup),
      formatMonth(x.to_fup),
      x.status === "PENDING" ? "Waiting for you" : "Applied",
      x.payment_date ? formatDate(x.payment_date) : "",
      formatDateTime(x.created_at),
    ]),
  );
  list(
    "F.U.P. updates",
    "F.U.P. updates",
    d.periodLabel ? `Changed ${d.periodLabel}` : "Last 30 days",
    [
      { header: "When", width: 20 },
      { header: "Policyholder", width: 30 },
      { header: "Policy No.", width: 13 },
      { header: "Old F.U.P.", width: 12 },
      { header: "New F.U.P.", width: 12 },
      { header: "Reason / source", width: 50 },
    ],
    d.history.map((h) => {
      const pol = h.policies as unknown as { policy_number: string; policyholder_name: string } | null;
      return [
        formatDateTime(h.updated_at),
        pol?.policyholder_name ?? "",
        pol?.policy_number ?? "",
        displayFieldValue("first_unpaid_premium", h.previous_value),
        displayFieldValue("first_unpaid_premium", h.new_value),
        h.update_reason ?? "",
      ];
    }),
  );
  list(
    "Imports",
    "Imports",
    d.periodLabel ? `Uploaded ${d.periodLabel}` : "All uploads",
    [
      { header: "Uploaded", width: 20 },
      { header: "Type", width: 20 },
      { header: "File", width: 40 },
      { header: "Rows", kind: "int" },
      { header: "Status", width: 14 },
    ],
    d.imports.map((b) => [formatDateTime(b.uploaded_at), IMPORT_TYPE_LABEL[b.import_type] ?? b.import_type, b.original_filename, b.total_records, BATCH_STATUS[b.status]?.label ?? b.status]),
  );
  list(
    "Recent customers",
    "Recently updated customers",
    "Latest 50",
    [
      { header: "Customer", width: 30 },
      { header: "Mobile", width: 13 },
      { header: "Updated", width: 20 },
    ],
    d.customers.map((c) => [c.full_name, c.mobile_number ?? "", formatDateTime(c.updated_at)]),
  );

  return workbookResponse(wb, `dashboard-${range ? `${range.from}_to_${range.to}` : d.today}.xlsx`);
}
