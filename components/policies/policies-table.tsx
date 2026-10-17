"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ColumnDef } from "@tanstack/react-table";
import { ChevronRight, Link2Off } from "lucide-react";
import { DataTable } from "@/components/data-table";
import { Badge } from "@/components/ui/primitives";
import { FupBadge } from "./fup-badge";
import { formatDate, formatINR } from "@/lib/utils/format";
import { CopyButton } from "@/components/copy-button";

export interface PolicyRow {
  id: string;
  policy_number: string;
  agency_code: string;
  policyholder_name: string;
  customer_id: string | null;
  plan_term_premium_term: string | null;
  sum_assured: number | null;
  payment_mode: string | null;
  premium_amount: number | null;
  first_unpaid_premium: string | null;
  date_of_commencement: string | null;
}

const columns: ColumnDef<PolicyRow, unknown>[] = [
  {
    header: "Policy No.",
    accessorKey: "policy_number",
    cell: ({ row }) => (
      <div>
        <span className="flex items-center gap-0.5">
          <Link href={`/policies/${row.original.id}`} className="tabular font-medium hover:underline" onClick={(e) => e.stopPropagation()}>
            {row.original.policy_number}
          </Link>
          <CopyButton value={row.original.policy_number} label="Copy policy number" className="h-6 w-6" />
        </span>
        <p className="text-xs text-muted-foreground">{row.original.agency_code}</p>
      </div>
    ),
  },
  {
    header: "Policyholder",
    accessorKey: "policyholder_name",
    cell: ({ row }) => (
      <span className="flex items-center gap-1.5">
        {row.original.policyholder_name}
        {!row.original.customer_id && <Link2Off className="h-3.5 w-3.5 text-amber-600" aria-label="Not linked to a customer" />}
      </span>
    ),
  },
  { header: "Plan/T/PT", accessorKey: "plan_term_premium_term", cell: ({ getValue }) => <span className="tabular">{(getValue() as string) ?? "—"}</span> },
  { header: "D.O.C.", accessorKey: "date_of_commencement", cell: ({ getValue }) => <span className="tabular">{formatDate(getValue() as string)}</span> },
  { header: "Sum assured", accessorKey: "sum_assured", meta: { className: "text-right" }, cell: ({ getValue }) => <span className="tabular">{formatINR(getValue() as number, true)}</span> },
  { header: "Mode", accessorKey: "payment_mode", cell: ({ getValue }) => (getValue() as string) ?? "—" },
  { header: "Premium", accessorKey: "premium_amount", meta: { className: "text-right" }, cell: ({ getValue }) => <span className="tabular">{formatINR(getValue() as number)}</span> },
  { header: "F.U.P.", accessorKey: "first_unpaid_premium", cell: ({ getValue }) => <FupBadge fup={getValue() as string | null} /> },
];

export function PoliciesTable({ rows }: { rows: PolicyRow[] }) {
  const router = useRouter();
  return (
    <DataTable
      columns={columns}
      data={rows}
      getRowId={(r) => r.id}
      onRowClick={(r) => router.push(`/policies/${r.id}`)}
      mobileCard={(p) => (
        <Link href={`/policies/${p.id}`} className="flex items-center gap-3 px-4 py-3 active:bg-muted">
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium">{p.policyholder_name}</p>
            <p className="tabular flex items-center text-xs text-muted-foreground">
              {p.policy_number}
              <CopyButton value={p.policy_number} label="Copy policy number" className="h-6 w-6" />
              · {p.payment_mode ?? "—"} {formatINR(p.premium_amount)}
            </p>
            {!p.customer_id && (
              <Badge variant="warning" className="mt-1">
                Not linked
              </Badge>
            )}
          </div>
          <FupBadge fup={p.first_unpaid_premium} />
          <ChevronRight className="h-4 w-4 text-muted-foreground" />
        </Link>
      )}
    />
  );
}
