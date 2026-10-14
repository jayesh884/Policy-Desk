"use client";

import * as React from "react";
import { flexRender, getCoreRowModel, useReactTable, type ColumnDef } from "@tanstack/react-table";
import { cn } from "@/lib/utils/cn";

/**
 * TanStack-powered table for server-paginated data. Renders a table from the
 * `md` breakpoint up and stacked cards (via `mobileCard`) on small screens.
 */
export function DataTable<T>({
  columns,
  data,
  mobileCard,
  onRowClick,
  rowClassName,
  getRowId,
}: {
  columns: ColumnDef<T, unknown>[];
  data: T[];
  mobileCard?: (row: T) => React.ReactNode;
  onRowClick?: (row: T) => void;
  rowClassName?: (row: T) => string | undefined;
  getRowId?: (row: T) => string;
}) {
  const table = useReactTable({
    data,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getRowId: getRowId ? (r) => getRowId(r) : undefined,
  });

  return (
    <>
      <div className={cn("w-full overflow-x-auto", mobileCard && "hidden md:block")}>
        <table className="w-full text-sm">
          <thead className="bg-muted/60">
            {table.getHeaderGroups().map((hg) => (
              <tr key={hg.id} className="border-b">
                {hg.headers.map((h) => (
                  <th
                    key={h.id}
                    className={cn(
                      "h-10 whitespace-nowrap px-3 text-left align-middle text-xs font-semibold uppercase tracking-wide text-muted-foreground",
                      (h.column.columnDef.meta as { className?: string } | undefined)?.className,
                    )}
                  >
                    {h.isPlaceholder ? null : flexRender(h.column.columnDef.header, h.getContext())}
                  </th>
                ))}
              </tr>
            ))}
          </thead>
          <tbody>
            {table.getRowModel().rows.map((row) => (
              <tr
                key={row.id}
                onClick={onRowClick ? () => onRowClick(row.original) : undefined}
                className={cn(
                  "border-b transition-colors last:border-0 hover:bg-muted/40",
                  onRowClick && "cursor-pointer",
                  rowClassName?.(row.original),
                )}
              >
                {row.getVisibleCells().map((cell) => (
                  <td
                    key={cell.id}
                    className={cn("px-3 py-2.5 align-middle", (cell.column.columnDef.meta as { className?: string } | undefined)?.className)}
                  >
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {mobileCard && <ul className="divide-y md:hidden">{data.map((row, i) => <li key={getRowId?.(row) ?? i}>{mobileCard(row)}</li>)}</ul>}
    </>
  );
}
