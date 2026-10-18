"use client";

import { useRef, useState, useSyncExternalStore } from "react";
import { FileSpreadsheet, FileText, Flag, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ManualStatusDialog } from "./manual-status-dialog";

/*
 * Ticked policies on the Policy Master. Kept in sessionStorage so the selection survives
 * paging, filtering and searching until it is cleared (or the tab is closed).
 */
const KEY = "policy-selection-v1";
type Entry = { n: string; h: string }; // policy number, holder
let cache: Map<string, Entry> | null = null;
const listeners = new Set<() => void>();
const EMPTY = new Map<string, Entry>();

function read(): Map<string, Entry> {
  if (cache) return cache;
  try {
    cache = new Map(Object.entries(JSON.parse(sessionStorage.getItem(KEY) ?? "{}") as Record<string, Entry>));
  } catch {
    cache = new Map();
  }
  return cache;
}
function write(next: Map<string, Entry>) {
  cache = next;
  try {
    sessionStorage.setItem(KEY, JSON.stringify(Object.fromEntries(next)));
  } catch {
    /* private mode: selection still works for this page */
  }
  listeners.forEach((l) => l());
}

export const selection = {
  toggle(id: string, e: Entry, on: boolean) {
    const next = new Map(read());
    if (on) next.set(id, e);
    else next.delete(id);
    write(next);
  },
  setMany(items: { id: string; e: Entry }[], on: boolean) {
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

export function useSelection(): Map<string, Entry> {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    read,
    () => EMPTY,
  );
}

/** Bottom bar while policies are ticked: export only those, or set their status. */
export function SelectionBar() {
  const sel = useSelection();
  const [statusOpen, setStatusOpen] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const fmtRef = useRef<HTMLInputElement>(null);
  if (!sel.size) return null;
  const ids = [...sel.keys()];

  const exportAs = (format: "xlsx" | "pdf") => {
    if (!formRef.current || !fmtRef.current) return;
    fmtRef.current.value = format;
    formRef.current.submit();
  };

  return (
    <>
      {/* Room under the table so the bar never covers the last rows. */}
      <div className="h-20" aria-hidden />
      <div className="fixed inset-x-3 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-40 mx-auto max-w-3xl md:bottom-5">
        <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-white p-2.5 shadow-[0_18px_50px_-12px_rgb(30_27_75/0.45)] ring-1 ring-indigo-200">
          <span className="inline-flex items-center gap-2 px-1.5 text-sm font-semibold text-slate-800">
            <span className="tabular flex h-7 min-w-7 items-center justify-center rounded-full bg-indigo-600 px-2 text-xs font-bold text-white">{sel.size}</span>
            selected
          </span>
          <div className="ml-auto flex flex-wrap gap-1.5">
            <Button size="sm" variant="outline" onClick={() => exportAs("xlsx")}>
              <FileSpreadsheet /> Excel
            </Button>
            <Button size="sm" variant="outline" onClick={() => exportAs("pdf")}>
              <FileText /> PDF
            </Button>
            <Button size="sm" variant="outline" className="border-red-200 text-red-700 hover:bg-red-50 hover:text-red-800" onClick={() => setStatusOpen(true)}>
              <Flag /> Status
            </Button>
            <Button size="sm" variant="ghost" onClick={() => selection.clear()} aria-label="Clear selection">
              <X /> Clear
            </Button>
          </div>
        </div>
      </div>
      {/* POST keeps long selections out of the URL; the response downloads as a file. */}
      <form ref={formRef} method="post" action="/policies/export" className="hidden">
        <input ref={fmtRef} type="hidden" name="format" defaultValue="xlsx" />
        <input type="hidden" name="ids" value={ids.join(",")} readOnly />
      </form>
      <ManualStatusDialog ids={ids} open={statusOpen} onOpenChange={setStatusOpen} />
    </>
  );
}
