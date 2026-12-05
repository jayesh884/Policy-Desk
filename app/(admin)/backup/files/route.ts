import { NextResponse } from "next/server";
import { requireAdminAction } from "@/lib/auth/admin";
import { createServiceClient } from "@/lib/supabase/service";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Every Storage bucket the app writes to (the full SQL backup re-creates these buckets). */
const BACKUP_BUCKETS = ["imports", "lead-files", "message-images"] as const;

type Svc = ReturnType<typeof createServiceClient>;

/** All file paths in a bucket (Storage lists one folder level at a time). */
async function listAll(svc: Svc, bucket: string, prefix = ""): Promise<{ path: string; size: number }[]> {
  const out: { path: string; size: number }[] = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await svc.storage.from(bucket).list(prefix, { limit: 1000, offset, sortBy: { column: "name", order: "asc" } });
    if (error) throw new Error(`${bucket}: ${error.message}`);
    const items = data ?? [];
    for (const it of items) {
      const full = prefix ? `${prefix}/${it.name}` : it.name;
      if (it.id === null) out.push(...(await listAll(svc, bucket, full))); // a folder
      else if (it.name !== ".emptyFolderPlaceholder") out.push({ path: full, size: Number((it.metadata as { size?: number } | null)?.size ?? 0) });
    }
    if (items.length < 1000) break;
  }
  return out;
}

/**
 * Lists the uploaded files with short-lived download links. The browser fetches them straight
 * from Storage and zips them with the SQL backup, so no big file passes through this server.
 */
export async function GET() {
  try {
    await requireAdminAction();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const svc = createServiceClient();
    const files: { bucket: string; path: string; size: number; url: string }[] = [];
    for (const bucket of BACKUP_BUCKETS) {
      const list = await listAll(svc, bucket);
      for (let i = 0; i < list.length; i += 500) {
        const part = list.slice(i, i + 500);
        const { data, error } = await svc.storage.from(bucket).createSignedUrls(
          part.map((f) => f.path),
          60 * 30,
        );
        if (error) throw new Error(`${bucket}: ${error.message}`);
        (data ?? []).forEach((d, j) => {
          if (d.signedUrl) files.push({ bucket, path: part[j].path, size: part[j].size, url: d.signedUrl });
        });
      }
    }
    return NextResponse.json({ files }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
