import { NextResponse, type NextRequest } from "next/server";
import { requireAdminAction } from "@/lib/auth/admin";
import { applyPolicyFilters, describePolicyFilters, matchesPolicyFilters, needsPostFilter, pickPolicyFilters } from "@/lib/services/policy-filters";
import { policiesPdf, type ExportPolicyRow } from "@/lib/services/pdf-export";
import { writeAudit } from "@/lib/services/audit";
import { formatDate, formatDateTime, formatMonth } from "@/lib/utils/format";
import { dueDateFromFup } from "@/lib/utils/normalize";
import { planName } from "@/lib/lic-plans";
import { MANUAL_STATUSES, policyStatus, statusText, todayIst } from "@/lib/utils/policy-status";

// Every policy column, the full customer profile and the survival-benefit schedule.
const COLUMNS =
  "*, customers(full_name, date_of_birth, mobile_number, email, address, is_active, portal_enabled, family_head_id), survival_benefits(installment_no, due_date, amount)";

type Customer = {
  full_name: string;
  date_of_birth: string | null;
  mobile_number: string | null;
  email: string | null;
  address: string | null;
  is_active: boolean;
  portal_enabled: boolean;
  family_head_id: string | null;
};
type Row = ExportPolicyRow &
  Record<string, unknown> & {
    id: string;
    customers: Customer | null;
    survival_benefits: { installment_no: number; due_date: string; amount: number }[] | null;
  };

const PER_YEAR: Record<string, number> = { Monthly: 12, SSS: 12, Quarterly: 4, "Half-Yearly": 2, Yearly: 1 };
const num = (v: unknown) => (v === null || v === undefined || v === "" ? "" : Number(v));
const date = (v: unknown) => (v ? formatDate(String(v)) : "");
function ageOn(dob: string | null, today: string) {
  if (!dob) return "";
  let a = Number(today.slice(0, 4)) - Number(dob.slice(0, 4));
  if (today.slice(5) < dob.slice(5)) a--;
  return a;
}

/**
 * Policy Master export.
 *  GET  ?format=xlsx|pdf&lang=en|hi|gu&q=&mode=&fup=&agency=&linked=&sort=&status=&date=&from=&to=  → same rows as the page
 *  POST format=xlsx|pdf, ids=<comma separated>                                       → only the ticked policies
 */
export async function GET(req: NextRequest) {
  const sp = Object.fromEntries(req.nextUrl.searchParams) as Record<string, string>;
  return exportPolicies(sp.format, sp, null, sp.lang);
}

export async function POST(req: NextRequest) {
  // Same-site form only.
  const origin = req.headers.get("origin");
  if (origin && origin !== req.nextUrl.origin) return new NextResponse("Forbidden", { status: 403 });
  const form = await req.formData();
  const ids = String(form.get("ids") ?? "")
    .split(",")
    .filter((id) => /^[0-9a-f-]{36}$/.test(id));
  if (!ids.length) return new NextResponse("Nothing selected", { status: 400 });
  return exportPolicies(String(form.get("format") ?? "xlsx"), {}, ids.slice(0, 5000), String(form.get("lang") ?? "en"));
}

async function exportPolicies(formatParam: string | undefined, sp: Record<string, string>, ids: string[] | null, lang?: string) {
  let ctx;
  try {
    ctx = await requireAdminAction();
  } catch {
    return new NextResponse("Unauthorized", { status: 401 });
  }
  const format = formatParam === "pdf" ? "pdf" : "xlsx";
  const filters = pickPolicyFilters(sp);

  const rows: Row[] = [];
  if (ids) {
    for (let i = 0; i < ids.length; i += 150) {
      const { data, error } = await ctx.supabase.from("policies").select(COLUMNS).in("id", ids.slice(i, i + 150));
      if (error) return new NextResponse(`Export failed: ${error.message}`, { status: 500 });
      rows.push(...((data ?? []) as unknown as Row[]));
    }
    rows.sort((a, b) => a.policyholder_name.localeCompare(b.policyholder_name) || a.policy_number.localeCompare(b.policy_number));
  } else {
    // Fetch every matching row (PostgREST returns at most 1000 per request).
    for (let from = 0; ; from += 1000) {
      const { data, error } = await applyPolicyFilters(ctx.supabase.from("policies").select(COLUMNS), filters).range(from, from + 999);
      if (error) return new NextResponse(`Export failed: ${error.message}`, { status: 500 });
      rows.push(...((data ?? []) as unknown as Row[]));
      if (!data || data.length < 1000) break;
    }
    if (needsPostFilter(filters)) {
      const kept = rows.filter((r) => matchesPolicyFilters(r, filters));
      rows.length = 0;
      rows.push(...kept);
    }
  }
  for (const r of rows) r.mobile = r.customers?.mobile_number ?? null;

  const filterText = ids ? "Ticked on Policy Master" : describePolicyFilters(filters);
  const stamp = new Date().toISOString().slice(0, 10);
  await writeAudit(ctx, "policies.exported", null, null, { format, rows: rows.length, filters: filterText, selected: !!ids });

  if (format === "pdf") {
    const pdf = policiesPdf(rows, ids ? "selected" : "master", filterText, lang);
    return new NextResponse(Buffer.from(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="policies-${stamp}.pdf"`,
        "Cache-Control": "no-store",
      },
    });
  }

  // Family head names for the "Family head" column.
  const headIds = [...new Set(rows.map((r) => r.customers?.family_head_id).filter((v): v is string => !!v))];
  const headName = new Map<string, string>();
  for (let i = 0; i < headIds.length; i += 150) {
    const { data } = await ctx.supabase.from("customers").select("id, full_name").in("id", headIds.slice(i, i + 150));
    for (const h of data ?? []) headName.set(h.id as string, h.full_name as string);
  }

  const today = todayIst();
  const XLSX = await import("xlsx");
  const sheetRows = rows.map((p, i) => {
    const c = p.customers;
    const st = policyStatus(p);
    const sb = [...(p.survival_benefits ?? [])].sort((a, b) => a.installment_no - b.installment_no);
    const nextSb = sb.find((s) => s.due_date >= today);
    const marked = p.manual_status ? MANUAL_STATUSES[String(p.manual_status)] : undefined;
    const noPremium = p.policy_status === "No premium due" && !p.first_unpaid_premium;
    const due = p.first_unpaid_premium && !marked && st.code !== "MATURED" && st.code !== "FULLY_PAID" ? dueDateFromFup(p.first_unpaid_premium, p.date_of_commencement) : null;
    return {
      "S.No": i + 1,
      "Policy No.": p.policy_number,
      "Agency Code": p.agency_code,
      Policyholder: p.policyholder_name,
      "Plan/T/PT": p.plan_term_premium_term ?? "",
      "Plan No.": p.plan_number ?? "",
      "Plan name": planName(p) ?? "",
      "Policy term (yrs)": num(p.policy_term),
      "PPT (yrs)": num(p.premium_paying_term),
      "D.O.C.": date(p.date_of_commencement),
      Mode: p.payment_mode ?? "",
      Premium: num(p.premium_amount),
      "Annualised premium": p.premium_amount !== null && PER_YEAR[p.payment_mode ?? ""] ? Number(p.premium_amount) * PER_YEAR[p.payment_mode!] : "",
      "Sum Assured": num(p.sum_assured),
      "F.U.P.": noPremium ? "No premium due" : p.first_unpaid_premium ? formatMonth(p.first_unpaid_premium) : "",
      "Next due date": due ? formatDate(due) : "",
      "F.U.P. source": (p.first_unpaid_premium_source as string | null) ?? "",
      "Last premium date": date(p.last_premium_date),
      "Maturity date": date(p.maturity_date),
      "Maturity amount": num(p.maturity_amount),
      "Age-100 benefit": num(p.age100_benefit),
      "SB installments": sb.length || "",
      "SB total": sb.length ? sb.reduce((a, s) => a + Number(s.amount), 0) : "",
      "Next SB": nextSb ? `${formatDate(nextSb.due_date)} · ${Number(nextSb.amount)}` : "",
      "SB schedule": sb.map((s) => `${s.installment_no}) ${formatDate(s.due_date)}: ${Number(s.amount)}`).join("; "),
      Nominee: (p.nominee_name as string | null) ?? "",
      "Nominee relation": (p.nominee_relation as string | null) ?? "",
      "Nominee age": num(p.nominee_age),
      "Revival amount": num(p.revival_amount),
      "Revival late fee": num(p.revival_late_fee),
      "Late fee up to": date(p.late_fee_upto),
      "Status (LIC rules)": statusText(st).label,
      "Status detail": statusText(st).detail,
      "Marked status": marked?.label ?? "",
      "Marked note": (p.manual_status_note as string | null) ?? "",
      "Marked on": p.manual_status_at ? formatDateTime(String(p.manual_status_at)) : "",
      "Status in LIC record": p.policy_status ?? "",
      "Latest due list": p.due_list_month ? formatMonth(String(p.due_list_month)) : "",
      "Due list flag": (p.due_list_flag as string | null) ?? "",
      "Installments due": num(p.due_list_installments),
      "Due list total": num(p.due_list_total_premium),
      "Policy source": String(p.source ?? "").replace(/_/g, " "),
      Customer: c?.full_name ?? "",
      "Customer DOB": date(c?.date_of_birth),
      Age: ageOn(c?.date_of_birth ?? null, today),
      "Mobile No.": c?.mobile_number ?? "",
      Email: c?.email ?? "",
      Address: c?.address ?? "",
      "Family head": c?.family_head_id ? headName.get(c.family_head_id) ?? "" : c ? "(self / none)" : "",
      "Portal access": c ? (c.portal_enabled ? "Yes" : "No") : "",
      "Customer active": c ? (c.is_active ? "Yes" : "No") : "Not linked",
      "Details synced": p.details_synced_at ? formatDateTime(String(p.details_synced_at)) : "",
      "Added on": p.created_at ? formatDateTime(String(p.created_at)) : "",
      "Last updated": p.updated_at ? formatDateTime(String(p.updated_at)) : "",
    };
  });
  const ws = XLSX.utils.json_to_sheet(sheetRows);
  const keys = sheetRows.length ? Object.keys(sheetRows[0]) : [];
  const WIDE: Record<string, number> = { Policyholder: 30, Customer: 28, "Plan name": 26, "SB schedule": 60, "Status detail": 50, Address: 50, Email: 28, "Marked note": 30, "Family head": 24 };
  ws["!cols"] = keys.map((k) => ({ wch: WIDE[k] ?? Math.max(10, Math.min(18, k.length + 2)) }));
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
