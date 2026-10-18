"use client";

import { useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ColumnDef } from "@tanstack/react-table";
import { Check, ChevronRight, Flag, Link2Off, Minus } from "lucide-react";
import { DataTable } from "@/components/data-table";
import { Badge } from "@/components/ui/primitives";
import { FupBadge } from "./fup-badge";
import { formatDate, formatINR } from "@/lib/utils/format";
import { CopyButton } from "@/components/copy-button";
import { PolicyStatusBadge } from "./policy-status-badge";
import { planName } from "@/lib/lic-plans";
import { cn } from "@/lib/utils/cn";
import { selection, useSelection } from "./policy-selection";
import { policyStatus } from "@/lib/utils/policy-status";

/** Whole-row tint by status: marked (surrender / FP / death / closed) red, in force green, lapsed yellow. */
function rowTone(p: PolicyRow): string | undefined {
  if (p.manual_status) return "bg-red-50/80 shadow-[inset_3px_0_0_rgb(239_68_68)] hover:bg-red-50";
  const code = policyStatus(p).code;
  if (code === "INFORCE") return "bg-emerald-50/70 shadow-[inset_3px_0_0_rgb(16_185_129)] hover:bg-emerald-50";
  if (code === "LAPSED") return "bg-yellow-50/90 shadow-[inset_3px_0_0_rgb(234_179_8)] hover:bg-yellow-100/70";
  return undefined;
}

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
  plan_number: string | null;
  premium_paying_term: number | null;
  maturity_date: string | null;
  policy_status: string | null;
  manual_status: string | null;
}

function Tick({ state, onChange, label }: { state: boolean | "some"; onChange: (on: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={state === "some" ? "mixed" : state}
      aria-label={label}
      onClick={(e) => {
        e.stopPropagation();
        e.preventDefault();
        onChange(state !== true);
      }}
      className="-m-2 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg hover:bg-indigo-50"
    >
      <span
        className={cn(
          "flex h-[18px] w-[18px] items-center justify-center rounded-[5px] border-2 transition-colors",
          state ? "border-indigo-600 bg-indigo-600 text-white" : "border-slate-300 bg-white",
        )}
      >
        {state === true ? <Check className="h-3 w-3" strokeWidth={3.5} /> : state === "some" ? <Minus className="h-3 w-3" strokeWidth={3.5} /> : null}
      </span>
    </button>
  );
}

const entry = (p: PolicyRow) => ({ id: p.id, e: { n: p.policy_number, h: p.policyholder_name } });

export function PoliciesTable({ rows }: { rows: PolicyRow[] }) {
  const router = useRouter();
  const sel = useSelection();
  const onPage = rows.filter((r) => sel.has(r.id)).length;
  const pageState: boolean | "some" = onPage === 0 ? false : onPage === rows.length ? true : "some";

  const columns = useMemo<ColumnDef<PolicyRow, unknown>[]>(
    () => [
      {
        id: "select",
        header: () => <Tick state={pageState} onChange={(on) => selection.setMany(rows.map(entry), on)} label="Select all on this page" />,
        cell: ({ row }) => (
          <Tick state={sel.has(row.original.id)} onChange={(on) => selection.toggle(row.original.id, entry(row.original).e, on)} label={`Select ${row.original.policy_number}`} />
        ),
        meta: { className: "w-10 pr-0" },
      },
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
            {row.original.manual_status && <Flag className="h-3.5 w-3.5 shrink-0 text-red-600" aria-label="Status marked" />}
            {row.original.policyholder_name}
            {!row.original.customer_id && <Link2Off className="h-3.5 w-3.5 text-amber-600" aria-label="Not linked to a customer" />}
          </span>
        ),
      },
      {
        header: "Plan/T/PT",
        accessorKey: "plan_term_premium_term",
        cell: ({ row }) => {
          const name = planName(row.original);
          return (
            <div>
              <span className="tabular">{row.original.plan_term_premium_term ?? "—"}</span>
              {name && <p className="max-w-[160px] truncate text-xs text-muted-foreground" title={name}>{name}</p>}
            </div>
          );
        },
      },
      { header: "D.O.C.", accessorKey: "date_of_commencement", cell: ({ getValue }) => <span className="tabular">{formatDate(getValue() as string)}</span> },
      { header: "Sum assured", accessorKey: "sum_assured", meta: { className: "text-right" }, cell: ({ getValue }) => <span className="tabular">{formatINR(getValue() as number, true)}</span> },
      { header: "Mode", accessorKey: "payment_mode", cell: ({ getValue }) => (getValue() as string) ?? "—" },
      { header: "Premium", accessorKey: "premium_amount", meta: { className: "text-right" }, cell: ({ getValue }) => <span className="tabular">{formatINR(getValue() as number)}</span> },
      {
        header: "F.U.P.",
        accessorKey: "first_unpaid_premium",
        cell: ({ row }) => <FupBadge fup={row.original.first_unpaid_premium} maturity={row.original.maturity_date} marked={row.original.manual_status} />,
      },
      { header: "Status", id: "status", cell: ({ row }) => <PolicyStatusBadge policy={row.original} /> },
    ],
    [rows, sel, pageState],
  );

  return (
    <DataTable
        columns={columns}
        data={rows}
        getRowId={(r) => r.id}
        onRowClick={(r) => router.push(`/policies/${r.id}`)}
        rowClassName={(r) => (sel.has(r.id) ? "bg-indigo-50/80 shadow-[inset_3px_0_0_rgb(79_70_229)] hover:bg-indigo-50" : rowTone(r))}
        mobileCard={(p) => (
          <div
            className={cn(
              "flex items-center gap-1 pl-3",
              sel.has(p.id) ? "bg-indigo-50/80 shadow-[inset_3px_0_0_rgb(79_70_229)]" : rowTone(p),
            )}
          >
            <span className="pl-2">
              <Tick state={sel.has(p.id)} onChange={(on) => selection.toggle(p.id, entry(p).e, on)} label={`Select ${p.policy_number}`} />
            </span>
            <Link href={`/policies/${p.id}`} className="flex min-w-0 flex-1 items-center gap-3 py-3 pl-2 pr-4 active:bg-muted">
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{p.policyholder_name}</p>
                {planName(p) && <p className="truncate text-xs text-muted-foreground">{planName(p)}</p>}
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
              <span className="flex flex-col items-end gap-1">
                <FupBadge fup={p.first_unpaid_premium} maturity={p.maturity_date} marked={p.manual_status} />
                <PolicyStatusBadge policy={p} />
              </span>
              <ChevronRight className="h-4 w-4 text-muted-foreground" />
            </Link>
          </div>
        )}
      />
  );
}
