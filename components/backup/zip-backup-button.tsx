"use client";

import { useState } from "react";
import { FileArchive, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

type FileItem = { bucket: string; path: string; size: number; url: string };

const README = (sql: string, files: FileItem[], failed: string[]) =>
  [
    "Policy Desk - full backup (database + uploaded files)",
    "",
    `Created: ${new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} (IST)`,
    `Database file: ${sql}`,
    "Excel copy of every table: policy-desk-all-data-<date>.xlsx (for reading only; restore uses the .sql file)",
    `Uploaded files: ${files.length - failed.length} (folder "storage/<bucket>/...")`,
    failed.length ? `NOT included (download failed): ${failed.join(", ")}` : "",
    "",
    "Restore:",
    "1. Create a NEW Supabase project.",
    `2. Run ${sql} in Supabase Dashboard -> SQL Editor (or psql -f). It creates every table,`,
    "   the login accounts, all data and the Storage buckets.",
    "3. Supabase Dashboard -> Storage: open each bucket (imports, lead-files, message-images) and",
    "   upload the contents of the matching storage/<bucket>/ folder, keeping the same folder names.",
    "4. Put the new project's URL and keys in the app settings (.env.local / Vercel) and restart.",
    "",
  ]
    .filter((l, i, a) => l !== "" || a[i - 1] !== "")
    .join("\n");

/** Builds one ZIP in the browser: the full SQL backup + every uploaded file from Storage. */
export function ZipBackupButton() {
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState("");

  const run = async () => {
    setBusy(true);
    try {
      setStep("Database…");
      const sqlRes = await fetch("/backup/download?type=full", { cache: "no-store" });
      if (!sqlRes.ok) throw new Error((await sqlRes.text()) || `Database backup failed (${sqlRes.status})`);
      const sql = await sqlRes.text();

      setStep("File list…");
      const listRes = await fetch("/backup/files", { cache: "no-store" });
      const list = (await listRes.json()) as { files?: FileItem[]; error?: string };
      if (!listRes.ok || !list.files) throw new Error(list.error || `File list failed (${listRes.status})`);
      const files = list.files;

      const { default: JSZip } = await import("jszip");
      const zip = new JSZip();
      const stamp = new Date().toISOString().slice(0, 10);
      const sqlName = `policy-desk-backup-full-${stamp}.sql`;
      zip.file(sqlName, sql);

      // Readable copy of every table; the ZIP is still useful if this part fails.
      setStep("Excel…");
      let excelOk = false;
      try {
        const x = await fetch("/backup/excel", { cache: "no-store" });
        if (x.ok) {
          zip.file(`policy-desk-all-data-${stamp}.xlsx`, await x.blob());
          excelOk = true;
        }
      } catch {
        /* reported below */
      }

      // A few downloads at a time: quick on Wi-Fi, gentle on a phone connection.
      const failed: string[] = [];
      let done = 0;
      let next = 0;
      const worker = async () => {
        while (next < files.length) {
          const f = files[next++];
          try {
            const r = await fetch(f.url);
            if (!r.ok) throw new Error(String(r.status));
            zip.file(`storage/${f.bucket}/${f.path}`, await r.blob());
          } catch {
            failed.push(`${f.bucket}/${f.path}`);
          }
          done++;
          setStep(`Files ${done}/${files.length}…`);
        }
      };
      await Promise.all(Array.from({ length: Math.min(4, files.length) }, worker));

      zip.file("README-RESTORE.txt", README(sqlName, files, failed));
      setStep("Packing ZIP…");
      const blob = await zip.generateAsync({ type: "blob", compression: "DEFLATE", compressionOptions: { level: 6 } });

      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `policy-desk-backup-${stamp}.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 60_000);

      if (!excelOk) toast.warning("The Excel copy could not be added. Download it separately from the Backup page.", { duration: 10000 });
      if (failed.length) toast.warning(`Backup saved, but ${failed.length} file(s) could not be downloaded. See README-RESTORE.txt in the ZIP.`, { duration: 10000 });
      else toast.success(`Backup saved: database + ${files.length} file(s)`);
    } catch (e) {
      toast.error(`Backup failed: ${(e as Error).message}`, { duration: 10000 });
    } finally {
      setBusy(false);
      setStep("");
    }
  };

  return (
    <Button className="mt-3 w-full" onClick={run} disabled={busy}>
      {busy ? <Loader2 className="animate-spin" /> : <FileArchive />} {busy ? step || "Preparing…" : "Download full backup (ZIP)"}
    </Button>
  );
}
