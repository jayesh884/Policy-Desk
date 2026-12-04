import { NextResponse } from "next/server";
import { requireAdminAction } from "@/lib/auth/admin";
import { leadFormPdf } from "@/lib/leads/form-pdf";
import { loadAgentInfo } from "@/lib/leads/agent";

/** Empty printable lead form to fill by hand (?kind=ADULT|CHILD). */
export async function GET(req: Request) {
  const kind = new URL(req.url).searchParams.get("kind") === "CHILD" ? "CHILD" : "ADULT";
  let ctx;
  try {
    ctx = await requireAdminAction();
  } catch {
    return new NextResponse("Unauthorized", { status: 401 });
  }
  const pdf = await leadFormPdf({ kind, data: null, agent: await loadAgentInfo(ctx.supabase) });
  return new NextResponse(Buffer.from(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="LIC-proposal-blank-form-${kind === "CHILD" ? "child-360" : "adult-300"}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}
