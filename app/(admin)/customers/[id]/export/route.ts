import { NextResponse } from "next/server";
import { requireAdminAction } from "@/lib/auth/admin";
import { customerPdf } from "@/lib/services/pdf-export";
import { writeAudit } from "@/lib/services/audit";
import type { SharePolicy } from "@/lib/services/share-text";

/** Customer details + all policies as a PDF download (?lang=en|hi|gu). */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return new NextResponse("Not found", { status: 404 });
  let ctx;
  try {
    ctx = await requireAdminAction();
  } catch {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  const [{ data: c }, { data: policies }] = await Promise.all([
    ctx.supabase.from("customers").select("full_name, date_of_birth, mobile_number, email, address").eq("id", id).maybeSingle(),
    ctx.supabase
      .from("policies")
      .select("policy_number, policyholder_name, plan_term_premium_term, plan_number, premium_paying_term, sum_assured, premium_amount, payment_mode, date_of_commencement, first_unpaid_premium, maturity_date, policy_status, manual_status, nominee_name, nominee_relation")
      .eq("customer_id", id)
      .order("date_of_commencement", { ascending: true }),
  ]);
  if (!c) return new NextResponse("Not found", { status: 404 });

  const lang = new URL(req.url).searchParams.get("lang");
  const pdf = customerPdf(c, (policies ?? []) as SharePolicy[], lang);
  await writeAudit(ctx, "customer.exported", "customer", id, { format: "pdf", lang });
  const name = c.full_name.replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "customer";
  return new NextResponse(Buffer.from(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${name}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}
