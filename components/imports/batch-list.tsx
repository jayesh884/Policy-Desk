import Link from "next/link";
import { ChevronRight, FolderClock } from "lucide-react";
import { Badge } from "@/components/ui/primitives";
import { EmptyState } from "@/components/ui/misc";
import { BATCH_STATUS, IMPORT_TYPE_LABEL } from "@/lib/constants";
import { formatDateTime, formatMonth } from "@/lib/utils/format";

export interface BatchRow {
  id: string;
  import_type: string;
  original_filename: string;
  status: string;
  agency_code: string | null;
  reporting_period: string | null;
  batch_label: string | null;
  uploaded_at: string;
  total_records: number;
  matched_records: number;
  new_records: number;
  updated_records: number;
  unmatched_records: number;
  invalid_records: number;
  duplicate_records: number;
  review_records: number;
}

export const BATCH_COLUMNS =
  "id, import_type, original_filename, status, agency_code, reporting_period, batch_label, uploaded_at, total_records, matched_records, new_records, updated_records, unmatched_records, invalid_records, duplicate_records, review_records";

export function BatchList({ batches, showType = false }: { batches: BatchRow[]; showType?: boolean }) {
  if (!batches.length) return <EmptyState icon={FolderClock} title="No imports yet" className="border-t" />;
  return (
    <ul className="divide-y border-t">
      {batches.map((b) => (
        <li key={b.id}>
          <Link href={`/imports/${b.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-muted/40 md:px-5">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{b.original_filename}</p>
              <p className="mt-0.5 flex flex-wrap gap-x-2 text-xs text-muted-foreground">
                {showType && <span>{IMPORT_TYPE_LABEL[b.import_type]}</span>}
                {b.agency_code && <span>Agency {b.agency_code}</span>}
                {b.reporting_period && (
                  <span>
                    {formatMonth(b.reporting_period)}
                    {b.batch_label ? ` (${b.batch_label} batch)` : ""}
                  </span>
                )}
                <span>{formatDateTime(b.uploaded_at)}</span>
              </p>
              <p className="mt-1 flex flex-wrap gap-1.5 text-xs">
                <Badge variant="neutral">{b.total_records} rows</Badge>
                {b.matched_records > 0 && <Badge variant="default">{b.matched_records} matched</Badge>}
                {b.new_records > 0 && <Badge variant="info">{b.new_records} new</Badge>}
                {b.updated_records > 0 && <Badge variant="success">{b.updated_records} updates</Badge>}
                {b.unmatched_records > 0 && <Badge variant="warning">{b.unmatched_records} unmatched</Badge>}
                {b.invalid_records > 0 && <Badge variant="danger">{b.invalid_records} invalid</Badge>}
                {b.status === "STAGED" && b.review_records > 0 && <Badge variant="warning">{b.review_records} to review</Badge>}
              </p>
            </div>
            <Badge variant={BATCH_STATUS[b.status].variant}>{BATCH_STATUS[b.status].label}</Badge>
            <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
          </Link>
        </li>
      ))}
    </ul>
  );
}
