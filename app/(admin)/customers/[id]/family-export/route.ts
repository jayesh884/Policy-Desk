import { NextResponse } from "next/server";
import { requireAdminAction } from "@/lib/auth/admin";
import { familyPdf, type FamilyMemberPdf } from "@/lib/services/pdf-export";
import { writeAudit } from "@/lib/services/audit";
import type { SharePolicy } from "@/lib/services/share-text";
import { VALUE_POLICY_COLS, currentValues, entriesByPolicy, parseShowParam, pickValues, type ValuePolicyFields } from "@/lib/policy-values";
import { loadValueEntries } from "@/lib/services/policy-values-data";

const POLICY_COLS = `id, customer_id, policy_number, policyholder_name, plan_term_premium_term, plan_number, premium_paying_term, sum_assured, premium_amount, payment_mode, date_of_commencement, first_unpaid_premium, maturity_date, policy_status, manual_status, nominee_name, nominee_relation, ${VALUE_POLICY_COLS}`;

/** The whole family (head + members) of this customer with all their policies in one PDF (?lang=en|hi|gu, ?show=…). */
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
  const { data: policyRows } = await ctx.supabase.from("policies").select(POLICY_COLS).in("customer_id", ids).order("date_of_commencement", { ascending: true });
  const sp = new URL(req.url).searchParams;
  const show = parseShowParam(sp.get("show"));
  const raw = (policyRows ?? []) as unknown as (SharePolicy & ValuePolicyFields & { id: string; customer_id: string })[];
  const byPolicy = entriesByPolicy(show.size ? await loadValueEntries(ctx.supabase, raw.map((p) => p.id)) : []);
  const policies = raw.map((p) => ({ ...p, values: pickValues(currentValues(p, byPolicy.get(p.id) ?? []), show) }));

  const members: FamilyMemberPdf[] = (fam ?? []).map((m) => ({
    full_name: m.full_name as string,
    date_of_birth: m.date_of_birth as string | null,
    mobile_number: m.mobile_number as string | null,
    email: m.email as string | null,
    address: m.address as string | null,
    is_head: m.id === rootId,
    policies: policies.filter((p) => p.customer_id === m.id),
  }));
  const lang = sp.get("lang");
  const pdf = familyPdf(members, lang);
  await writeAudit(ctx, "family.exported", "customer", rootId, { format: "pdf", lang, members: members.length, values: [...show] });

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
