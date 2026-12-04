"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import { Check, Minus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils/cn";

/*
 * Ticked rows on a list page. Kept in sessionStorage so the selection survives paging,
 * filtering and searching until it is cleared (or the tab is closed). One store per list.
 */
export type SelEntry = { n: string; h: string }; // label (policy number), holder

export function createSelection(key: string) {
  let cache: Map<string, SelEntry> | null = null;
  const listeners = new Set<() => void>();
  const EMPTY = new Map<string, SelEntry>();

  const read = (): Map<string, SelEntry> => {
    if (cache) return cache;
    try {
      cache = new Map(Object.entries(JSON.parse(sessionStorage.getItem(key) ?? "{}") as Record<string, SelEntry>));
    } catch {
      cache = new Map();
    }
    return cache;
  };
  const write = (next: Map<string, SelEntry>) => {
    cache = next;
    try {
      sessionStorage.setItem(key, JSON.stringify(Object.fromEntries(next)));
    } catch {
      /* private mode: selection still works for this page */
    }
    listeners.forEach((l) => l());
  };

  const store = {
    toggle(id: string, e: SelEntry, on: boolean) {
      const next = new Map(read());
      if (on) next.set(id, e);
      else next.delete(id);
      write(next);
    },
    setMany(items: { id: string; e: SelEntry }[], on: boolean) {
      const next = new Map(read());
      for (const it of items) {
        if (on) next.set(it.id, it.e);
        else next.delete(it.id);
      }
      write(next);
    },
    clear() {
      write(new Map());
    },
  };

  function useSel(): Map<string, SelEntry> {
    return useSyncExternalStore(
      (l) => {
        listeners.add(l);
        return () => listeners.delete(l);
      },
      read,
      () => EMPTY,
    );
  }

  return { store, useSel };
}

/** Checkbox button (no native input, so focusing it never scrolls the page). */
export function Tick({ state, onChange, label }: { state: boolean | "some"; onChange: (on: boolean) => void; label: string }) {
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
      className="-m-2 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors hover:bg-indigo-50"
    >
      <span
        className={cn(
          "flex h-[18px] w-[18px] items-center justify-center rounded-[5px] border-2 transition-colors",
          state ? "border-indigo-600 bg-indigo-600 text-white" : "border-slate-300 bg-white hover:border-indigo-400",
        )}
      >
        {state === true ? <Check className="h-3 w-3" strokeWidth={3.5} /> : state === "some" ? <Minus className="h-3 w-3" strokeWidth={3.5} /> : null}
      </span>
    </button>
  );
}

/** Floating bar shown while rows are ticked. */
export function SelectionBarShell({ count, onClear, children }: { count: number; onClear: () => void; children: ReactNode }) {
  if (!count) return null;
  return (
    <>
      {/* Room under the list so the bar never covers the last rows. */}
      <div className="h-20" aria-hidden />
      <div className="fixed inset-x-3 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-40 mx-auto max-w-3xl md:bottom-5">
        <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-white p-2.5 shadow-[0_18px_50px_-12px_rgb(0_0_0/0.45)] ring-1 ring-indigo-200">
          <span className="inline-flex items-center gap-2 px-1.5 text-sm font-semibold text-slate-800">
            <span className="tabular flex h-7 min-w-7 items-center justify-center rounded-full bg-indigo-600 px-2 text-xs font-semibold text-white">{count}</span>
            selected
          </span>
          <div className="ml-auto flex flex-wrap gap-1.5">
            {children}
            <Button size="sm" variant="ghost" onClick={onClear} aria-label="Clear selection">
              <X /> Clear
            </Button>
          </div>
        </div>
      </div>
    </>
  );
}
