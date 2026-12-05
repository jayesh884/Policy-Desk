"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CloudOff, CloudUpload, Loader2, TriangleAlert, X } from "lucide-react";
import { toast } from "sonner";
import { dismissFailures, flushOutbox, useOutbox } from "@/lib/offline/outbox";
import { cn } from "@/lib/utils/cn";

/** Sends saves kept on this phone once the app is online again, and shows what is still waiting. */
export function OutboxSync() {
  const { items, failed } = useOutbox();
  const router = useRouter();
  const [online, setOnline] = useState(true);
  const [busy, setBusy] = useState(false);
  const [showFailed, setShowFailed] = useState(false);

  const sync = useCallback(async () => {
    setBusy(true);
    try {
      const { sent, failed: bad } = await flushOutbox();
      if (sent) {
        toast.success(`${sent} change${sent === 1 ? "" : "s"} saved from this phone`);
        router.refresh();
      }
      if (bad) toast.error(`${bad} change${bad === 1 ? "" : "s"} could not be saved. Tap the red note to see why.`, { duration: 10000 });
    } finally {
      setBusy(false);
    }
  }, [router]);

  useEffect(() => {
    setOnline(navigator.onLine);
    const up = () => {
      setOnline(true);
      void sync();
    };
    const down = () => setOnline(false);
    window.addEventListener("online", up);
    window.addEventListener("offline", down);
    return () => {
      window.removeEventListener("online", up);
      window.removeEventListener("offline", down);
    };
  }, [sync]);

  // Try on open and every 30 s while something is waiting ("online" events are not always fired).
  useEffect(() => {
    if (!items.length) return;
    if (navigator.onLine) void sync();
    const t = setInterval(() => navigator.onLine && void sync(), 30_000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items.length]);

  if (!items.length && !failed.length && online) return null;

  return (
    <div className="pointer-events-none fixed inset-x-3 top-3 z-50 flex flex-col items-center gap-2">
      {(items.length > 0 || !online) && (
        <div
          className={cn(
            "pointer-events-auto flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-semibold shadow-lg ring-1",
            online ? "bg-amber-50 text-amber-900 ring-amber-200" : "bg-neutral-900 text-white ring-neutral-700",
          )}
        >
          {online ? <CloudUpload className="h-4 w-4" /> : <CloudOff className="h-4 w-4" />}
          <span>
            {!online && "Offline. "}
            {items.length
              ? `${items.length} change${items.length === 1 ? "" : "s"} saved on this phone, ${online ? "sending…" : "will sync when online"}`
              : "Changes you save are kept on this phone"}
          </span>
          {online && items.length > 0 && (
            <button type="button" onClick={() => void sync()} disabled={busy} className="ml-1 rounded-full bg-amber-200/70 px-2 py-0.5 hover:bg-amber-200">
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Sync now"}
            </button>
          )}
        </div>
      )}
      {failed.length > 0 && (
        <div className="pointer-events-auto w-full max-w-md rounded-xl bg-white text-xs shadow-lg ring-1 ring-red-200">
          <div className="flex items-center gap-2 px-3 py-2 font-semibold text-red-700">
            <TriangleAlert className="h-4 w-4" />
            <button type="button" className="flex-1 text-left" onClick={() => setShowFailed((v) => !v)}>
              {failed.length} offline change{failed.length === 1 ? "" : "s"} not saved {showFailed ? "▲" : "▼"}
            </button>
            <button type="button" aria-label="Dismiss" onClick={dismissFailures} className="rounded p-0.5 text-red-500 hover:bg-red-50">
              <X className="h-4 w-4" />
            </button>
          </div>
          {showFailed && (
            <ul className="max-h-60 divide-y overflow-auto border-t">
              {failed.map((f) => (
                <li key={f.id} className="px-3 py-2">
                  <p className="font-medium text-slate-800">{f.label}</p>
                  <p className="text-red-600">{f.error}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
