import Link from "next/link";
import { FileSpreadsheet, FileText, ReceiptIndianRupee } from "lucide-react";
import { requireAdmin } from "@/lib/auth/admin";
import { Card } from "@/components/ui/primitives";
import { PageHeader, Pagination } from "@/components/ui/misc";
import { FilterBar } from "@/components/filter-bar";
import { BatchList, BATCH_COLUMNS, type BatchRow } from "@/components/imports/batch-list";
import { buildHref, pageParam, sanitizeSearch } from "@/lib/utils/search";

export const metadata = { title: "Import History" };
const PAGE_SIZE = 20;

export default async function ImportHistoryPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string; type?: string; status?: string }>;
}) {
  const sp = await searchParams;
  const { supabase } = await requireAdmin();
  const page = pageParam(sp.page);
  const q = sanitizeSearch(sp.q);

  let query = supabase
    .from("import_batches")
    .select(BATCH_COLUMNS, { count: "exact" })
    .order("uploaded_at", { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (sp.type && ["EXCEL_MASTER", "PREMIUM_DUE_LIST", "COMMISSION_BILL"].includes(sp.type)) query = query.eq("import_type", sp.type);
  if (sp.status && ["STAGED", "APPLIED", "DISCARDED"].includes(sp.status)) query = query.eq("status", sp.status);
  if (q) query = query.ilike("original_filename", `%${q}%`);
  const { data, count } = await query;

  const shortcuts = [
    { href: "/imports/excel", label: "Master Excel", icon: FileSpreadsheet },
    { href: "/imports/premium-due", label: "Due List PDF", icon: FileText },
    { href: "/imports/commission", label: "Commission PDF", icon: ReceiptIndianRupee },
  ];

  return (
    <>
      <PageHeader title="Imports" description="Every uploaded file, its status and summary" />
      <div className="mb-4 grid grid-cols-3 gap-2 md:gap-3">
        {shortcuts.map((s) => (
          <Link
            key={s.href}
            href={s.href}
            className="flex flex-col items-center gap-1.5 rounded-lg border bg-card p-3 text-center text-xs font-medium shadow-card hover:border-primary/40 sm:flex-row sm:text-sm"
          >
            <s.icon className="h-5 w-5 text-primary" />
            Upload {s.label}
          </Link>
        ))}
      </div>
      <Card className="overflow-hidden">
        <FilterBar
          placeholder="Search file name"
          filters={[
            {
              name: "type",
              label: "All types",
              options: [
                { value: "EXCEL_MASTER", label: "Excel Master" },
                { value: "PREMIUM_DUE_LIST", label: "Premium Due List" },
                { value: "COMMISSION_BILL", label: "Commission Bill" },
              ],
            },
            {
              name: "status",
              label: "Any status",
              options: [
                { value: "STAGED", label: "Awaiting review" },
                { value: "APPLIED", label: "Applied" },
                { value: "DISCARDED", label: "Discarded" },
              ],
            },
          ]}
        />
        <BatchList batches={(data ?? []) as BatchRow[]} showType />
        {(count ?? 0) > PAGE_SIZE && (
          <Pagination page={page} pageSize={PAGE_SIZE} total={count ?? 0} makeHref={(p) => buildHref("/imports", { ...sp, page: p })} />
        )}
      </Card>
    </>
  );
}
