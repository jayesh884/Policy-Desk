import { NextResponse } from "next/server";
import { requireAdminAction } from "@/lib/auth/admin";
import { writeAudit } from "@/lib/services/audit";
import { leadFormPdf } from "@/lib/leads/form-pdf";
import { loadAgentInfo } from "@/lib/leads/agent";
import { lifeAssuredName, type LeadData, type LeadKind } from "@/lib/leads/schema";

/** Lead as a PDF (?mask=1 hides the bank account number). Marks the lead Exported. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return new NextResponse("Not found", { status: 404 });
  let ctx;
  try {
    ctx = await requireAdminAction();
  } catch {
    return new NextResponse("Unauthorized", { status: 401 });
  }
  const [{ data: lead }, agent] = await Promise.all([
    ctx.supabase.from("leads").select("kind, status, data, created_at").eq("id", id).maybeSingle(),
    loadAgentInfo(ctx.supabase),
  ]);
  if (!lead) return new NextResponse("Not found", { status: 404 });
  const leadCtx = { kind: lead.kind as LeadKind, data: (lead.data ?? {}) as LeadData };
  const pdf = await leadFormPdf({
    kind: leadCtx.kind,
    data: leadCtx.data,
    agent,
    createdAt: lead.created_at as string,
    maskAccount: new URL(req.url).searchParams.get("mask") === "1",
    loadImage: async (path) => {
      if (!path.startsWith(`${id}/`)) return null;
      const format = path.endsWith(".png") ? "PNG" : path.endsWith(".jpg") ? "JPEG" : null;
      if (!format) return null;
      const { data } = await ctx.supabase.storage.from("lead-files").download(path);
      return data ? { data: new Uint8Array(await data.arrayBuffer()), format } : null;
    },
  });

  if (lead.status !== "CONVERTED") await ctx.supabase.from("leads").update({ status: "EXPORTED", exported_at: new Date().toISOString() }).eq("id", id);
  await writeAudit(ctx, "lead.exported", "lead", id, { format: "pdf" });

  const name = (lifeAssuredName(leadCtx) || "lead").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "lead";
  return new NextResponse(Buffer.from(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${name}-LIC-proposal.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}
