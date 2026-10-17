import { NextResponse, type NextRequest } from "next/server";
import { requireAdminAction } from "@/lib/auth/admin";
import { writeAudit } from "@/lib/services/audit";
import { buildBackupSql } from "@/lib/services/backup";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Downloads the database backup: ?type=full (schema + data) | data (data only). */
export async function GET(req: NextRequest) {
  let ctx;
  try {
    ctx = await requireAdminAction();
  } catch {
    return new NextResponse("Unauthorized", { status: 401 });
  }
  const kind = req.nextUrl.searchParams.get("type") === "data" ? "data" : "full";
  try {
    const { sql, counts } = await buildBackupSql(kind);
    await writeAudit(ctx, "backup.downloaded", null, null, { type: kind, rows: Object.values(counts).reduce((a, b) => a + b, 0) });
    const stamp = new Date().toISOString().slice(0, 10);
    return new NextResponse(sql, {
      headers: {
        "Content-Type": "application/sql; charset=utf-8",
        "Content-Disposition": `attachment; filename="policy-desk-backup-${kind}-${stamp}.sql"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (e) {
    return new NextResponse(`Backup failed: ${(e as Error).message}`, { status: 500 });
  }
}
