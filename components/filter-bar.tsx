"use client";

import { useEffect, useState, useTransition, type ReactNode } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { Check, ChevronDown, Loader2, Search, SlidersHorizontal, X } from "lucide-react";
import { Input } from "@/components/ui/primitives";
import { Select } from "@/components/ui/select";
import { DatePicker } from "@/components/ui/date-picker";
import { cn } from "@/lib/utils/cn";

export interface FilterOption {
  name: string;
  label: string;
  options: { value: string; label: string }[];
  /** Several values can be picked; stored comma-separated in the URL. */
  multi?: boolean;
  /** Takes the full row in the two-column phone layout (long labels). */
  wide?: boolean;
}

export interface DateRangeOption {
  from: string; // URL param names
  to: string;
  label: string;
}

/** Search box + select filters that sync to the URL (server components re-render with new data). */
export function FilterBar({
  placeholder,
  filters = [],
  dateRange,
  actions,
}: {
  placeholder: string;
  filters?: FilterOption[];
  dateRange?: DateRangeOption;
  /** Buttons at the end of the search row (e.g. a bulk action for ticked rows). */
  actions?: ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();
  const [q, setQ] = useState(params.get("q") ?? "");
  const [panelOpen, setPanelOpen] = useState(false); // phones: filters collapse behind a button

  const push = (updates: Record<string, string>) => {
    const sp = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(updates)) {
      if (v) sp.set(k, v);
      else sp.delete(k);
    }
    sp.delete("page");
    startTransition(() => router.replace(`${pathname}${sp.toString() ? `?${sp}` : ""}`));
  };

  useEffect(() => {
    const current = params.get("q") ?? "";
    if (q === current) return;
    const t = setTimeout(() => push({ q }), 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const from = dateRange ? params.get(dateRange.from) ?? "" : "";
  const to = dateRange ? params.get(dateRange.to) ?? "" : "";

  const activeCount = filters.filter((f) => params.get(f.name)).length + (from || to ? 1 : 0);
  const hasPanel = filters.length > 0 || !!dateRange;
  const clearAll = () =>
    push(Object.fromEntries([...filters.map((f) => [f.name, ""]), ...(dateRange ? [[dateRange.from, ""], [dateRange.to, ""]] : [])]));

  return (
    <div className="flex min-w-0 flex-col gap-2.5 p-3 md:p-4">
      <div className="flex min-w-0 items-center gap-2">
        <div className="relative min-w-0 flex-1 xl:max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={placeholder}
            className="pl-9 pr-9"
            aria-label="Search"
            type="search"
          />
          {pending ? (
            <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center"><Loader2 className="h-4 w-4 animate-spin text-muted-foreground" /></span>
          ) : (
            q && (
              <button
                type="button"
                onClick={() => setQ("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground"
                aria-label="Clear search"
              >
                <X className="h-4 w-4" />
              </button>
            )
          )}
        </div>
        {hasPanel && (
          <button
            type="button"
            onClick={() => setPanelOpen((o) => !o)}
            aria-expanded={panelOpen}
            className={cn(
              "relative inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg border px-3 text-sm font-semibold transition-colors sm:hidden",
              panelOpen || activeCount ? "border-indigo-200 bg-indigo-50 text-indigo-700" : "border-input bg-white text-slate-700",
            )}
          >
            <SlidersHorizontal className="h-4 w-4" /> Filters
            {activeCount > 0 && (
              <span className="tabular flex h-5 min-w-5 items-center justify-center rounded-full bg-indigo-600 px-1 text-[11px] font-semibold text-white">
                {activeCount}
              </span>
            )}
          </button>
        )}
        {actions}
      </div>

      {hasPanel && (
        <div className={cn("min-w-0 flex-col gap-2.5 sm:flex", panelOpen ? "flex" : "hidden")}>
          {filters.length > 0 && (
            <div className="grid min-w-0 grid-cols-2 gap-2 sm:flex sm:flex-wrap">
              {filters.map((f) =>
                f.multi ? (
                  <MultiSelect
                    key={f.name}
                    filter={f}
                    value={params.get(f.name) ?? ""}
                    onChange={(v) => push({ [f.name]: v })}
                    className={cn(f.wide && "col-span-2")}
                  />
                ) : (
                  <Select
                    key={f.name}
                    ariaLabel={f.label}
                    value={params.get(f.name) ?? ""}
                    onValueChange={(v) => push({ [f.name]: v })}
                    options={f.options}
                    emptyLabel={f.label}
                    highlightActive
                    className={cn("sm:w-auto sm:min-w-[170px] sm:max-w-[300px]", f.wide && "col-span-2")}
                  />
                ),
              )}
            </div>
          )}

          {dateRange && (
            <div className="grid min-w-0 grid-cols-[1fr_auto_1fr] items-center gap-2 text-sm sm:flex sm:flex-wrap">
              <span className="col-span-3 text-xs font-semibold uppercase tracking-wide text-slate-500 sm:text-sm sm:font-medium sm:normal-case sm:tracking-normal sm:text-slate-600">
                {dateRange.label}
              </span>
              <DatePicker
                ariaLabel="From date"
                value={from}
                max={to || undefined}
                onChange={(v) => push({ [dateRange.from]: v })}
                className="min-w-0 sm:w-[170px]"
                inputClassName={cn("h-10 sm:h-9", from && "border-indigo-300 bg-indigo-50/60")}
              />
              <span className="text-center text-xs text-slate-400">to</span>
              <DatePicker
                ariaLabel="To date"
                value={to}
                min={from || undefined}
                onChange={(v) => push({ [dateRange.to]: v })}
                className="min-w-0 sm:w-[170px]"
                inputClassName={cn("h-10 sm:h-9", to && "border-indigo-300 bg-indigo-50/60")}
              />
              {(from || to) && (
                <button
                  type="button"
                  onClick={() => push({ [dateRange.from]: "", [dateRange.to]: "" })}
                  className="col-span-3 inline-flex h-9 items-center justify-center gap-1 rounded-lg px-2.5 text-sm font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800 sm:col-span-1"
                >
                  <X className="h-4 w-4" /> Clear dates
                </button>
              )}
            </div>
          )}

          {activeCount > 0 && (
            <button
              type="button"
              onClick={clearAll}
              className="inline-flex h-9 items-center justify-center gap-1 self-start rounded-lg px-2 text-sm font-semibold text-indigo-600 hover:bg-indigo-50 sm:hidden"
            >
              <X className="h-4 w-4" /> Clear all filters
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function MultiSelect({
  filter,
  value,
  onChange,
  className,
}: {
  filter: FilterOption;
  value: string;
  onChange: (v: string) => void;
  className?: string;
}) {
  const valid = new Set(filter.options.map((o) => o.value));
  const selected = value.split(",").filter((v) => valid.has(v));
  const [draft, setDraft] = useState<string[]>(selected);
  const [open, setOpen] = useState(false);

  const label =
    selected.length === 0
      ? filter.label
      : selected.length <= 2
        ? selected.map((v) => filter.options.find((o) => o.value === v)?.label ?? v).join(" + ")
        : `${selected.length} selected`;

  const commit = (next: string[]) => {
    // Keep the option order stable in the URL.
    const ordered = filter.options.map((o) => o.value).filter((v) => next.includes(v));
    if (ordered.join(",") !== selected.join(",")) onChange(ordered.join(","));
  };

  return (
    <DropdownMenu.Root
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (o) setDraft(selected);
        else commit(draft); // closing by clicking outside / Escape also applies
      }}
    >
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          aria-label={filter.label}
          className={cn(
            "flex h-10 w-full min-w-0 items-center justify-between gap-2 rounded-lg border border-input bg-white pl-3 pr-2.5 text-left text-sm font-medium text-slate-700 shadow-[0_1px_2px_rgb(0_0_0/0.04)] transition-[border-color,box-shadow,background-color] hover:border-slate-300 focus-visible:border-primary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 sm:w-auto sm:min-w-[170px] sm:max-w-[260px] md:h-9",
            selected.length > 0 && "border-indigo-300 bg-indigo-50/60 text-indigo-800",
            className,
          )}
        >
          <span className="truncate">{label}</span>
          <ChevronDown className="h-4 w-4 shrink-0 text-slate-500" />
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={6}
          className="z-50 min-w-[max(200px,var(--radix-dropdown-menu-trigger-width))] rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg data-[state=open]:animate-in data-[state=open]:fade-in-0"
        >
          {filter.options.map((o) => {
            const checked = draft.includes(o.value);
            return (
              <DropdownMenu.CheckboxItem
                key={o.value}
                checked={checked}
                onSelect={(e) => e.preventDefault()}
                onCheckedChange={(c) => setDraft((d) => (c ? [...d, o.value] : d.filter((x) => x !== o.value)))}
                className="flex cursor-pointer select-none items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-slate-700 outline-none data-[highlighted]:bg-slate-50"
              >
                <span
                  className={cn(
                    "flex h-4 w-4 shrink-0 items-center justify-center rounded border",
                    checked ? "border-indigo-600 bg-indigo-600 text-white" : "border-slate-300 bg-white",
                  )}
                >
                  {checked && <Check className="h-3 w-3" strokeWidth={3} />}
                </span>
                {o.label}
              </DropdownMenu.CheckboxItem>
            );
          })}
          <DropdownMenu.Separator className="my-1 h-px bg-slate-100" />
          <div className="flex items-center justify-between gap-2 px-1 pb-0.5 pt-1">
            <button
              type="button"
              onClick={() => setDraft([])}
              className="rounded-md px-2 py-1.5 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800"
            >
              Clear
            </button>
            <button
              type="button"
              onClick={() => {
                commit(draft);
                setOpen(false);
              }}
              className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-600"
            >
              Apply
            </button>
          </div>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
