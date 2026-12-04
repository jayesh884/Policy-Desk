import { NextResponse } from "next/server";
import { requireAdminAction } from "@/lib/auth/admin";

/** A lead's photo / signature from the private bucket (agent only). ?p=<storage path> */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const path = new URL(req.url).searchParams.get("p") ?? "";
  // Only files inside this lead's folder.
  if (!/^[0-9a-f-]{36}$/.test(id) || !new RegExp(`^${id}/[0-9a-f-]{36}\\.(jpg|png|webp)$`).test(path)) {
    return new NextResponse("Not found", { status: 404 });
  }
  let ctx;
  try {
    ctx = await requireAdminAction();
  } catch {
    return new NextResponse("Unauthorized", { status: 401 });
  }
  const { data, error } = await ctx.supabase.storage.from("lead-files").download(path);
  if (error || !data) return new NextResponse("Not found", { status: 404 });
  return new NextResponse(Buffer.from(await data.arrayBuffer()), {
    headers: { "Content-Type": data.type || "image/jpeg", "Cache-Control": "private, max-age=3600" },
  });
}
