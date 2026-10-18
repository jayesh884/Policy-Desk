import { NextResponse } from "next/server";
import { requireAdminAction } from "@/lib/auth/admin";
import { familyPdf, type FamilyMemberPdf } from "@/lib/services/pdf-export";
import { writeAudit } from "@/lib/services/audit";
import type { SharePolicy } from "@/lib/services/share-text";

const POLICY_COLS =
  "customer_id, policy_number, policyholder_name, plan_term_premium_term, plan_number, premium_paying_term, sum_assured, premium_amount, payment_mode, date_of_commencement, first_unpaid_premium, maturity_date, policy_status, manual_status, nominee_name, nominee_relation";

/** The whole family (head + members) of this customer with all their policies in one PDF (?lang=en|hi|gu). */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return new NextResponse("Not found", { status: 404 });
  let ctx;
  try {
    ctx = await requireAdminAction();
  } catch {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  const { data: me } = await ctx.supabase.from("customers").select("id, family_head_id").eq("id", id).maybeSingle();
  if (!me) return new NextResponse("Not found", { status: 404 });
  const rootId = (me.family_head_id as string | null) ?? me.id;
  const { data: fam } = await ctx.supabase
    .from("customers")
    .select("id, full_name, date_of_birth, mobile_number, email, address")
    .or(`id.eq.${rootId},family_head_id.eq.${rootId}`)
    .eq("is_active", true);
  const ids = (fam ?? []).map((m) => m.id as string);
  if (!ids.length) return new NextResponse("Not found", { status: 404 });
  const { data: policies } = await ctx.supabase.from("policies").select(POLICY_COLS).in("customer_id", ids).order("date_of_commencement", { ascending: true });

  const members: FamilyMemberPdf[] = (fam ?? []).map((m) => ({
    full_name: m.full_name as string,
    date_of_birth: m.date_of_birth as string | null,
    mobile_number: m.mobile_number as string | null,
    email: m.email as string | null,
    address: m.address as string | null,
    is_head: m.id === rootId,
    policies: ((policies ?? []) as (SharePolicy & { customer_id: string })[]).filter((p) => p.customer_id === m.id),
  }));
  const lang = new URL(req.url).searchParams.get("lang");
  const pdf = familyPdf(members, lang);
  await writeAudit(ctx, "family.exported", "customer", rootId, { format: "pdf", lang, members: members.length });

  const head = members.find((m) => m.is_head) ?? members[0];
  const name = head.full_name.replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "family";
  return new NextResponse(Buffer.from(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${name}-family-policies.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}
