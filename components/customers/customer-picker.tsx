"use client";

import { useEffect, useState } from "react";
import { Check, Loader2, Search } from "lucide-react";
import { Input } from "@/components/ui/primitives";
import { cn } from "@/lib/utils/cn";
import { formatDate } from "@/lib/utils/format";
import { searchCustomersAction } from "@/app/(admin)/customers/actions";

export interface PickedCustomer {
  id: string;
  full_name: string;
  date_of_birth: string | null;
  mobile_number: string | null;
  email?: string | null;
}

export function CustomerPicker({
  value,
  onChange,
  excludeId,
}: {
  value: PickedCustomer | null;
  onChange: (c: PickedCustomer | null) => void;
  excludeId?: string;
}) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<PickedCustomer[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (q.trim().length < 2) {
      setResults([]);
      return;
    }
    let cancelled = false;
    setLoading(true);
    const t = setTimeout(async () => {
      try {
        const r = await searchCustomersAction(q);
        if (!cancelled) setResults(r.filter((c) => c.id !== excludeId));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [q, excludeId]);

  return (
    <div className="space-y-2">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name or mobile" className="pl-9" />
        {loading && <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center"><Loader2 className="h-4 w-4 animate-spin text-muted-foreground" /></span>}
      </div>
      {value && (
        <div className="flex items-center justify-between rounded-md border border-primary/30 bg-accent px-3 py-2 text-sm">
          <span>
            <span className="font-medium">{value.full_name}</span>
            <span className="text-muted-foreground"> · DOB {formatDate(value.date_of_birth)}</span>
          </span>
          <button type="button" className="text-xs text-primary underline" onClick={() => onChange(null)}>
            Clear
          </button>
        </div>
      )}
      {results.length > 0 && (
        <ul className="max-h-56 divide-y overflow-y-auto rounded-md border">
          {results.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                onClick={() => {
                  onChange(c);
                  setQ("");
                  setResults([]);
                }}
                className={cn("flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-muted", value?.id === c.id && "bg-accent")}
              >
                <span className="flex-1">
                  <span className="font-medium">{c.full_name}</span>
                  <span className="block text-xs text-muted-foreground">
                    DOB {formatDate(c.date_of_birth)} · {c.mobile_number ?? "no mobile"}
                  </span>
                </span>
                {value?.id === c.id && <Check className="h-4 w-4 text-primary" />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
