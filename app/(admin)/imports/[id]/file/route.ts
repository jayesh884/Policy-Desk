import { NextResponse } from "next/server";
import { requireAdminAction } from "@/lib/auth/admin";
import { writeAudit } from "@/lib/services/audit";

/** Redirects to a short-lived signed URL for the original uploaded file. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return new NextResponse("Not found", { status: 404 });

  let ctx;
  try {
    ctx = await requireAdminAction();
  } catch {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  const { supabase } = ctx;
  const { data: batch } = await supabase.from("import_batches").select("storage_path, original_filename").eq("id", id).maybeSingle();
  if (!batch?.storage_path) return new NextResponse("Not found", { status: 404 });
  await writeAudit(ctx, "import.file_downloaded", "import_batch", id, { filename: batch.original_filename });

  const { data, error } = await supabase.storage.from("imports").createSignedUrl(batch.storage_path, 60, { download: true });
  if (error || !data) return new NextResponse("File unavailable", { status: 404 });
  return NextResponse.redirect(data.signedUrl);
}
