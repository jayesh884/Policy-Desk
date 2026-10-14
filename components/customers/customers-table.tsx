"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ColumnDef } from "@tanstack/react-table";
import { ChevronRight, ShieldCheck } from "lucide-react";
import { DataTable } from "@/components/data-table";
import { Badge } from "@/components/ui/primitives";
import { formatDate } from "@/lib/utils/format";

export interface CustomerRow {
  id: string;
  full_name: string;
  mobile_number: string | null;
  date_of_birth: string | null;
  email: string | null;
  is_active: boolean;
  portal_enabled: boolean;
  policy_count: number;
}

const columns: ColumnDef<CustomerRow, unknown>[] = [
  {
    header: "Name",
    accessorKey: "full_name",
    cell: ({ row }) => (
      <div className="flex items-center gap-2">
        <Link href={`/customers/${row.original.id}`} className="font-medium hover:underline" onClick={(e) => e.stopPropagation()}>
          {row.original.full_name}
        </Link>
        {!row.original.is_active && <Badge variant="neutral">Inactive</Badge>}
        {row.original.portal_enabled && <ShieldCheck className="h-4 w-4 text-emerald-600" aria-label="Portal enabled" />}
      </div>
    ),
  },
  { header: "Mobile", accessorKey: "mobile_number", cell: ({ getValue }) => <span className="tabular">{(getValue() as string) ?? "—"}</span> },
  { header: "Date of birth", accessorKey: "date_of_birth", cell: ({ getValue }) => <span className="tabular">{formatDate(getValue() as string)}</span> },
  { header: "Email", accessorKey: "email", cell: ({ getValue }) => <span className="text-muted-foreground">{(getValue() as string) ?? "—"}</span> },
  {
    header: "Policies",
    accessorKey: "policy_count",
    meta: { className: "text-right" },
    cell: ({ getValue }) => <span className="tabular font-medium">{getValue() as number}</span>,
  },
];

export function CustomersTable({ rows }: { rows: CustomerRow[] }) {
  const router = useRouter();
  return (
    <DataTable
      columns={columns}
      data={rows}
      getRowId={(r) => r.id}
      onRowClick={(r) => router.push(`/customers/${r.id}`)}
      mobileCard={(r) => (
        <Link href={`/customers/${r.id}`} className="flex items-center gap-3 px-4 py-3 active:bg-muted">
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-1.5 truncate font-medium">
              {r.full_name}
              {r.portal_enabled && <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" />}
            </p>
            <p className="text-xs text-muted-foreground">
              {r.mobile_number ?? "No mobile"} · DOB {formatDate(r.date_of_birth)}
            </p>
          </div>
          <Badge variant="neutral">{r.policy_count} {r.policy_count === 1 ? "policy" : "policies"}</Badge>
          <ChevronRight className="h-4 w-4 text-muted-foreground" />
        </Link>
      )}
    />
  );
}
