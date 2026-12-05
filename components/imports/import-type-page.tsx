import { requireAdmin } from "@/lib/auth/admin";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/primitives";
import { PageHeader } from "@/components/ui/misc";
import { UploadCard } from "./upload-card";
import { BatchList, BATCH_COLUMNS, type BatchRow } from "./batch-list";
import type { ImportType } from "@/lib/importers/types";

export async function ImportTypePage({
  type,
  title,
  description,
  accept,
  multiple,
  uploadTitle,
  uploadDescription,
  rules,
  actions,
}: {
  type: ImportType;
  title: string;
  description: string;
  accept: string;
  multiple?: boolean;
  uploadTitle: string;
  uploadDescription: string;
  rules: React.ReactNode[];
  /** Buttons in the page header (e.g. a template download). */
  actions?: React.ReactNode;
}) {
  const { supabase } = await requireAdmin();
  const { data } = await supabase
    .from("import_batches")
    .select(BATCH_COLUMNS)
    .eq("import_type", type)
    .order("uploaded_at", { ascending: false })
    .limit(15);

  return (
    <>
      <PageHeader title={title} description={description} actions={actions} />
      <div className="grid gap-4 xl:grid-cols-5">
        <div className="min-w-0 space-y-4 xl:col-span-3">
          <UploadCard type={type} accept={accept} multiple={multiple} title={uploadTitle} description={uploadDescription} />
          <Card className="overflow-hidden">
            <CardHeader>
              <CardTitle>Previous uploads</CardTitle>
            </CardHeader>
            <BatchList batches={(data ?? []) as BatchRow[]} />
          </Card>
        </div>
        <Card className="h-fit xl:col-span-2">
          <CardHeader>
            <CardTitle>How this import works</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-3 text-sm text-muted-foreground">
              {rules.map((r, i) => (
                <li key={i} className="flex gap-2.5">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent text-[11px] font-semibold text-primary">
                    {i + 1}
                  </span>
                  <span>{r}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
