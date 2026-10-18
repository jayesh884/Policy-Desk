import { NextResponse, type NextRequest } from "next/server";
import { requireAdminAction } from "@/lib/auth/admin";
import { writeAudit } from "@/lib/services/audit";
import { loadBenefitList, loadBenefitsByKeys, type BenefitRow } from "@/lib/services/benefits";
import { addCards, addTable, newWorkbook, titleBand, workbookResponse, type Column, type Tone } from "@/lib/services/excel";
import { planName } from "@/lib/lic-plans";
import { formatDate } from "@/lib/utils/format";
import { policyStatus, statusText, todayIst } from "@/lib/utils/policy-status";

/**
 * Survival benefits & maturities as a styled Excel file.
 *  GET  ?type=&period=&q=   → the same rows as the page (period=all → every date)
 *  POST keys=<comma list>   → only the ticked rows
 */
export async function GET(req: NextRequest) {
  const sp = Object.fromEntries(req.nextUrl.searchParams) as Record<string, string>;
  return exportBenefits(sp, null);
}

export async function POST(req: NextRequest) {
  const origin = req.headers.get("origin");
  if (origin && origin !== req.nextUrl.origin) return new NextResponse("Forbidden", { status: 403 });
  const form = await req.formData();
  const keys = String(form.get("keys") ?? "")
    .split(",")
    .filter((k) => /^(sb|maturity):[0-9a-f-]{36}:(\d+|m)$/.test(k))
    .slice(0, 5000);
  if (!keys.length) return new NextResponse("Nothing selected", { status: 400 });
  return exportBenefits({}, keys);
}

type Pol = Record<string, unknown> & {
  id: string;
  customers: { full_name: string; date_of_birth: string | null; mobile_number: string | null; email: string | null; address: string | null } | null;
};

async function exportBenefits(sp: Record<string, string>, keys: string[] | null) {
  let ctx;
  try {
    ctx = await requireAdminAction();
  } catch {
    return new NextResponse("Unauthorized", { status: 401 });
  }
  const today = todayIst();
  let rows: BenefitRow[];
  let label: string;
  if (keys) {
    rows = await loadBenefitsByKeys(ctx.supabase, keys);
    label = `Ticked on the Benefits page (${rows.length})`;
  } else {
    const r = await loadBenefitList(ctx.supabase, sp, today);
    rows = r.rows;
    label = r.label;
  }

  // Full policy + customer details for each row.
  const ids = [...new Set(rows.map((r) => r.policy_id))];
  const pol = new Map<string, Pol>();
  for (let i = 0; i < ids.length; i += 150) {
    const { data } = await ctx.supabase
      .from("policies")
      .select("*, customers(full_name, date_of_birth, mobile_number, email, address)")
      .in("id", ids.slice(i, i + 150));
    for (const p of (data ?? []) as Pol[]) pol.set(p.id, p);
  }
  await writeAudit(ctx, "benefits.exported", null, null, { rows: rows.length, filters: label, selected: !!keys });

  const sum = (k: "sb" | "maturity") => rows.filter((r) => r.kind === k).reduce((a, r) => a + (r.amount ?? 0), 0);
  const cnt = (k: "sb" | "maturity") => rows.filter((r) => r.kind === k).length;

  const wb = newWorkbook();
  const ws = wb.addWorksheet("Benefits", { properties: { tabColor: { argb: "FF6366F1" } } });
  const columns: Column[] = [
    { header: "#", width: 6, kind: "int" },
    { header: "Type", width: 18 },
    { header: "Date", width: 12 },
    { header: "When", width: 14 },
    { header: "Amount", width: 14, kind: "money" },
    { header: "Policy No.", width: 13 },
    { header: "Policyholder", width: 28 },
    { header: "Customer", width: 28 },
    { header: "Mobile", width: 13 },
    { header: "Email", width: 26 },
    { header: "Address", width: 40 },
    { header: "DOB", width: 12 },
    { header: "Plan/T/PT", width: 12 },
    { header: "Plan name", width: 24 },
    { header: "Sum assured", width: 14, kind: "money" },
    { header: "Premium", width: 12, kind: "money" },
    { header: "Mode", width: 12 },
    { header: "D.O.C.", width: 12 },
    { header: "Maturity date", width: 13 },
    { header: "Maturity amount", width: 15, kind: "money" },
    { header: "Nominee", width: 22 },
    { header: "Policy status", width: 18 },
    { header: "Agency", width: 11 },
  ];
  let r = titleBand(ws, "Survival benefits & maturities", label, columns.length);
  r = addCards(
    ws,
    r,
    [
      { label: "Survival benefits", value: cnt("sb"), tone: "indigo" },
      { label: "SB amount", value: sum("sb"), tone: "indigo", money: true },
      { label: "Maturities", value: cnt("maturity"), tone: "violet" },
      { label: "Maturity amount (approx.)", value: sum("maturity"), tone: "violet", money: true },
    ],
    4,
  );
  const body = rows.map((b, i) => {
    const p = pol.get(b.policy_id);
    const c = p?.customers ?? null;
    const days = Math.round((Date.parse(b.date) - Date.parse(today)) / 86400000);
    return [
      i + 1,
      b.kind === "sb" ? `Survival benefit${b.installment_no ? ` #${b.installment_no}` : ""}` : "Maturity",
      formatDate(b.date),
      days === 0 ? "today" : days > 0 ? `in ${days} days` : `received (${-days} days ago)`,
      b.amount,
      b.policy_number,
      b.policyholder_name,
      c?.full_name ?? b.customer_name ?? "",
      c?.mobile_number ?? b.mobile ?? "",
      c?.email ?? "",
      c?.address ?? "",
      c?.date_of_birth ? formatDate(c.date_of_birth) : "",
      b.plan_term_premium_term ?? "",
      planName(b) ?? "",
      p?.sum_assured === null || p?.sum_assured === undefined ? null : Number(p.sum_assured),
      p?.premium_amount === null || p?.premium_amount === undefined ? null : Number(p.premium_amount),
      (p?.payment_mode as string | null) ?? "",
      p?.date_of_commencement ? formatDate(String(p.date_of_commencement)) : "",
      p?.maturity_date ? formatDate(String(p.maturity_date)) : "",
      p?.maturity_amount === null || p?.maturity_amount === undefined ? null : Number(p.maturity_amount),
      [p?.nominee_name, p?.nominee_relation].filter(Boolean).join(" · "),
      p ? statusText(policyStatus(p as never)).label : "",
      (p?.agency_code as string | null) ?? "",
    ];
  });
  addTable(ws, r, columns, body, {
    caption: `${rows.length} row${rows.length === 1 ? "" : "s"}`,
    rowTone: (i): Tone | undefined => (rows[i].date < today ? "emerald" : rows[i].kind === "maturity" ? "violet" : undefined),
  });

  const stamp = today;
  return workbookResponse(wb, `benefits-${stamp}.xlsx`);
}
