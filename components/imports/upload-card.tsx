"use client";

import { useSafeTransition } from "@/lib/hooks/use-safe-transition";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, FileUp, Loader2, UploadCloud, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/primitives";
import { cn } from "@/lib/utils/cn";
import type { FileIssue, ImportType } from "@/lib/importers/types";
import { uploadImportAction } from "@/app/(admin)/imports/actions";

const MAX = 4 * 1024 * 1024;

export function UploadCard({
  type,
  accept,
  title,
  description,
  multiple = false,
}: {
  type: ImportType;
  accept: string;
  title: string;
  description: string;
  multiple?: boolean;
}) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [drag, setDrag] = useState(false);
  const [pending, start] = useSafeTransition();
  const [problems, setProblems] = useState<{ file: string; error: string; issues?: FileIssue[]; existingBatchId?: string }[]>([]);

  const pick = (list: FileList | null) => {
    if (!list) return;
    const chosen = Array.from(list).slice(0, multiple ? 10 : 1);
    const tooBig = chosen.find((f) => f.size > MAX);
    if (tooBig) {
      toast.error(`${tooBig.name} is larger than 4 MB`);
      return;
    }
    setProblems([]);
    setFiles(chosen);
  };

  // A file chosen before the page finished hydrating would otherwise be ignored.
  useEffect(() => {
    if (input.current?.files?.length) pick(input.current.files);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const upload = () =>
    start(async () => {
      const failed: typeof problems = [];
      let lastBatch: string | null = null;
      let staged = 0;
      for (const f of files) {
        const fd = new FormData();
        fd.set("type", type);
        fd.set("file", f);
        const res = await uploadImportAction(fd);
        if (res.ok) {
          staged++;
          lastBatch = res.batchId;
        } else {
          failed.push({ file: f.name, error: res.error, issues: res.issues, existingBatchId: res.existingBatchId });
        }
      }
      setProblems(failed);
      setFiles([]);
      if (input.current) input.current.value = "";
      if (staged) toast.success(`${staged} file${staged > 1 ? "s" : ""} ready for review`);
      if (staged === 1 && failed.length === 0 && lastBatch) router.push(`/imports/${lastBatch}`);
      else router.refresh();
    });

  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div
          role="button"
          tabIndex={0}
          onClick={() => input.current?.click()}
          onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && input.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setDrag(true);
          }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDrag(false);
            pick(e.dataTransfer.files);
          }}
          className={cn(
            "flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed px-4 py-10 text-center transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            drag ? "border-primary bg-accent" : "border-input hover:border-primary/50 hover:bg-muted/40",
          )}
        >
          <UploadCloud className="mb-2 h-8 w-8 text-primary" />
          <p className="text-sm font-medium">
            <span className="hidden sm:inline">Drag and drop, or </span>
            <span className="text-primary">choose {multiple ? "files" : "a file"}</span>
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {accept.replaceAll(",", ", ")} · up to 4 MB{multiple ? " each" : ""}
          </p>
          <input
            ref={input}
            type="file"
            accept={accept}
            multiple={multiple}
            className="sr-only"
            onChange={(e) => pick(e.target.files)}
          />
        </div>

        {files.length > 0 && (
          <ul className="space-y-2">
            {files.map((f) => (
              <li key={f.name} className="flex items-center gap-3 rounded-md border bg-muted/30 px-3 py-2 text-sm">
                <FileUp className="h-4 w-4 shrink-0 text-primary" />
                <span className="min-w-0 flex-1 truncate">{f.name}</span>
                <span className="text-xs text-muted-foreground">{(f.size / 1024).toFixed(0)} KB</span>
                <button
                  type="button"
                  aria-label={`Remove ${f.name}`}
                  onClick={() => setFiles((fs) => fs.filter((x) => x !== f))}
                  className="rounded p-1 text-muted-foreground hover:text-foreground"
                >
                  <X className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        )}

        {problems.map((p) => (
          <div key={p.file} role="alert" className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800">
            <p className="flex items-center gap-2 font-medium">
              <AlertCircle className="h-4 w-4" /> {p.file}: {p.error}
            </p>
            {p.issues && (
              <ul className="mt-1 list-disc pl-6">
                {p.issues.map((i) => (
                  <li key={i.message}>{i.message}</li>
                ))}
              </ul>
            )}
            {p.existingBatchId && (
              <Link href={`/imports/${p.existingBatchId}`} className="mt-1 inline-block underline">
                Open the existing import
              </Link>
            )}
          </div>
        ))}

        <Button onClick={upload} disabled={files.length === 0 || pending} className="w-full sm:w-auto">
          {pending ? <Loader2 className="animate-spin" /> : <FileUp />}
          {pending ? "Reading file…" : "Upload and preview"}
        </Button>
        <p className="text-xs text-muted-foreground">
          Uploading never changes your data. You will review every record before anything is applied.
        </p>
      </CardContent>
    </Card>
  );
}
