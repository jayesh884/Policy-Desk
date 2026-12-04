"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Check, ChevronDown, Search, X } from "lucide-react";
import { cn } from "@/lib/utils/cn";

/*
 * Touch-friendly single choice.
 *  - Up to 4 short options: a row of tap buttons (no popup at all).
 *  - Longer lists: a sheet that slides up from the bottom on phones (centred card on wider
 *    screens) with a search box and 48px rows. Native <select> showed a huge unstyled list.
 */
export function ChoiceSelect({
  id,
  label,
  value,
  options,
  onChange,
  invalid,
}: {
  id: string;
  label: string;
  value: string | undefined;
  options: readonly string[];
  onChange: (v: string | undefined) => void;
  invalid?: boolean;
}) {
  const segmented = options.length <= 4 && options.every((o) => o.length <= 16);
  if (segmented) {
    return (
      <div role="radiogroup" aria-labelledby={`${id}-label`} className={cn("grid gap-2", options.length === 2 ? "grid-cols-2" : options.length === 3 ? "grid-cols-3" : "grid-cols-2 min-[400px]:grid-cols-4")}>
        {options.map((o) => {
          const on = value === o;
          return (
            <button
              key={o}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => onChange(on ? undefined : o)}
              className={cn(
                "flex min-h-12 items-center justify-center gap-1.5 rounded-lg border px-2 text-center text-[15px] font-medium leading-tight transition-colors md:min-h-11 md:text-sm",
                on ? "border-blue-600 bg-blue-600 text-white" : "border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50",
              )}
            >
              {on && <Check className="h-4 w-4 shrink-0" />}
              <span>{o}</span>
            </button>
          );
        })}
      </div>
    );
  }
  return <SheetSelect id={id} label={label} value={value} options={options} onChange={onChange} invalid={invalid} />;
}

function SheetSelect({ id, label, value, options, onChange, invalid }: { id: string; label: string; value: string | undefined; options: readonly string[]; onChange: (v: string | undefined) => void; invalid?: boolean }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const search = useRef<HTMLInputElement>(null);
  const searchable = options.length > 8;

  useEffect(() => {
    if (!open) return;
    setQ("");
    // Phones: no auto-focus, so the keyboard does not cover the list.
    if (searchable && window.matchMedia("(pointer: fine)").matches) setTimeout(() => search.current?.focus(), 50);
  }, [open, searchable]);

  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return options;
    // "Other" stays reachable while searching.
    return options.filter((o) => o.toLowerCase().includes(t) || o === "Other");
  }, [q, options]);

  const pick = (o: string | undefined) => {
    onChange(o);
    setOpen(false);
  };

  return (
    <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
      <DialogPrimitive.Trigger asChild>
        <button
          id={id}
          type="button"
          aria-haspopup="dialog"
          className={cn(
            "flex h-12 w-full items-center justify-between gap-2 rounded-lg border bg-white px-3.5 text-left text-base shadow-[0_1px_1px_rgb(0_0_0/0.03)] transition-[border-color,box-shadow] hover:border-neutral-300 focus-visible:border-neutral-900 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-neutral-900/10 md:h-11 md:text-sm",
            invalid ? "border-rose-400" : "border-input",
          )}
        >
          <span className={cn("min-w-0 truncate", value ? "text-neutral-900" : "text-neutral-400")}>{value || "Select…"}</span>
          <ChevronDown className="h-4 w-4 shrink-0 text-neutral-500" />
        </button>
      </DialogPrimitive.Trigger>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/30 backdrop-blur-[2px] data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          className={cn(
            "fixed z-50 flex flex-col bg-white shadow-[0_24px_60px_-16px_rgb(0_0_0/0.3)] data-[state=open]:animate-in data-[state=open]:fade-in-0",
            // Phone: bottom sheet that stays clear of the home indicator.
            "inset-x-0 bottom-0 max-h-[85dvh] rounded-t-2xl pb-[env(safe-area-inset-bottom)] data-[state=open]:slide-in-from-bottom",
            // Tablet / desktop: centred card.
            "sm:inset-auto sm:left-1/2 sm:top-1/2 sm:max-h-[min(80dvh,640px)] sm:w-[min(92vw,480px)] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-xl sm:pb-0 sm:data-[state=open]:zoom-in-95 sm:data-[state=open]:slide-in-from-bottom-0",
          )}
        >
          <div className="mx-auto mt-2 h-1.5 w-10 shrink-0 rounded-full bg-neutral-200 sm:hidden" aria-hidden />
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-neutral-100 px-4 py-3">
            <DialogPrimitive.Title className="min-w-0 truncate text-base font-semibold">{label}</DialogPrimitive.Title>
            <DialogPrimitive.Close className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-neutral-500 hover:bg-neutral-100" aria-label="Close">
              <X className="h-5 w-5" />
            </DialogPrimitive.Close>
          </div>
          {searchable && (
            <div className="shrink-0 border-b border-neutral-100 p-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
                <input
                  ref={search}
                  type="search"
                  inputMode="search"
                  enterKeyHint="search"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Search…"
                  aria-label={`Search ${label}`}
                  className="h-12 w-full rounded-lg border border-input bg-neutral-50 pl-10 pr-3 text-base outline-none focus:border-neutral-900 focus:bg-white md:h-11 md:text-sm"
                />
              </div>
            </div>
          )}
          <ul role="listbox" aria-label={label} className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2">
            {value && (
              <li>
                <button type="button" onClick={() => pick(undefined)} className="flex min-h-12 w-full items-center rounded-lg px-3 text-left text-[15px] text-neutral-500 hover:bg-neutral-50 md:text-sm">
                  Clear selection
                </button>
              </li>
            )}
            {shown.map((o) => {
              const on = o === value;
              return (
                <li key={o} role="option" aria-selected={on}>
                  <button
                    type="button"
                    onClick={() => pick(o)}
                    className={cn(
                      "flex min-h-12 w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-[15px] leading-snug transition-colors md:text-sm",
                      on ? "bg-blue-50 font-semibold text-blue-700" : "text-neutral-800 hover:bg-neutral-50 active:bg-neutral-100",
                    )}
                  >
                    <span className="min-w-0">{o}</span>
                    {on && <Check className="h-4 w-4 shrink-0" />}
                  </button>
                </li>
              );
            })}
            {!shown.length && <li className="px-3 py-6 text-center text-sm text-neutral-500">Nothing matches “{q}”</li>}
          </ul>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
