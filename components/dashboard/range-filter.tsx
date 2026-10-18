"use client";

import { useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { CalendarRange, Loader2, RotateCcw } from "lucide-react";
import { DatePicker } from "@/components/ui/date-picker";
import { cn } from "@/lib/utils/cn";

const pad = (n: number) => String(n).padStart(2, "0");
function today(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}
function shift(iso: string, days: number) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Quick ranges. Indian financial year runs 1 April – 31 March. */
function presets() {
  const t = today();
  const y = Number(t.slice(0, 4));
  const m = Number(t.slice(5, 7));
  const fyStart = m >= 4 ? y : y - 1;
  const lastMonthEnd = shift(`${t.slice(0, 7)}-01`, -1);
  return [
    { key: "this-month", label: "This month", from: `${t.slice(0, 7)}-01`, to: shift(`${m === 12 ? y + 1 : y}-${pad(m === 12 ? 1 : m + 1)}-01`, -1) },
    { key: "last-month", label: "Last month", from: `${lastMonthEnd.slice(0, 7)}-01`, to: lastMonthEnd },
    { key: "30d", label: "Last 30 days", from: shift(t, -29), to: t },
    { key: "fy", label: `FY ${fyStart}-${String(fyStart + 1).slice(2)}`, from: `${fyStart}-04-01`, to: `${fyStart + 1}-03-31` },
    { key: "last-fy", label: `FY ${fyStart - 1}-${String(fyStart).slice(2)}`, from: `${fyStart - 1}-04-01`, to: `${fyStart}-03-31` },
    { key: "year", label: `Year ${y}`, from: `${y}-01-01`, to: `${y}-12-31` },
  ];
}

export function DashboardRangeFilter() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, start] = useTransition();
  const from = params.get("from") ?? "";
  const to = params.get("to") ?? "";
  const active = !!(from || to);

  const go = (next: { from?: string; to?: string }) => {
    const sp = new URLSearchParams(params.toString());
    for (const k of ["from", "to"] as const) {
      const v = next[k] ?? "";
      if (v) sp.set(k, v);
      else sp.delete(k);
    }
    start(() => router.replace(`${pathname}${sp.toString() ? `?${sp}` : ""}`, { scroll: false }));
  };

  return (
    <div
      className={cn(
        "mb-4 rounded-2xl border bg-white p-3 shadow-[0_1px_2px_rgb(15_23_42/0.04)] sm:p-4",
        active ? "border-indigo-200 ring-2 ring-indigo-100" : "border-slate-200/80",
      )}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="mr-1 inline-flex items-center gap-1.5 text-sm font-semibold text-slate-700">
          <CalendarRange className="h-4 w-4 text-indigo-600" /> Period
          {pending && <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-500" />}
        </span>
        <div className="flex flex-wrap gap-1.5">
          {presets().map((p) => {
            const on = from === p.from && to === p.to;
            return (
              <button
                key={p.key}
                type="button"
                onClick={() => go({ from: p.from, to: p.to })}
                className={cn(
                  "rounded-full px-3 py-1.5 text-xs font-semibold ring-1 transition-colors",
                  on ? "bg-indigo-600 text-white ring-indigo-600" : "bg-white text-slate-600 ring-slate-200 hover:bg-indigo-50 hover:text-indigo-700",
                )}
              >
                {p.label}
              </button>
            );
          })}
        </div>
      </div>
      <div className="mt-3 grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:flex sm:flex-wrap">
        <DatePicker ariaLabel="From date" value={from} max={to || undefined} onChange={(v) => go({ from: v, to })} className="min-w-0 sm:w-[170px]" />
        <span className="text-center text-xs text-slate-400">to</span>
        <DatePicker ariaLabel="To date" value={to} min={from || undefined} onChange={(v) => go({ from, to: v })} className="min-w-0 sm:w-[170px]" />
        <button
          type="button"
          onClick={() => go({})}
          disabled={!active}
          className="col-span-3 inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-3 text-sm font-semibold text-slate-600 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-40 sm:col-span-1 md:h-9"
        >
          <RotateCcw className="h-4 w-4" /> Reset filter
        </button>
        {active && (
          <span className="col-span-3 text-xs text-slate-500 sm:col-span-1">
            Showing policies started, dues, updates and commission in this period
          </span>
        )}
      </div>
    </div>
  );
}
