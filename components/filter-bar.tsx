"use client";

import { useEffect, useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Loader2, Search, X } from "lucide-react";
import { Input, NativeSelect } from "@/components/ui/primitives";

export interface FilterOption {
  name: string;
  label: string;
  options: { value: string; label: string }[];
}

/** Search box + select filters that sync to the URL (server components re-render with new data). */
export function FilterBar({ placeholder, filters = [] }: { placeholder: string; filters?: FilterOption[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();
  const [q, setQ] = useState(params.get("q") ?? "");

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

  return (
    <div className="flex min-w-0 flex-col gap-2 p-3 md:p-4 xl:flex-row xl:items-center">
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
          <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-muted-foreground" />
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
      {filters.length > 0 && (
        <div className="grid min-w-0 grid-cols-2 gap-2 sm:flex sm:flex-wrap xl:ml-auto xl:justify-end">
          {filters.map((f) => (
            <NativeSelect
              key={f.name}
              aria-label={f.label}
              value={params.get(f.name) ?? ""}
              onChange={(e) => push({ [f.name]: e.target.value })}
              className="min-w-0 sm:w-auto sm:min-w-[150px] sm:max-w-[220px]"
            >
              <option value="">{f.label}</option>
              {f.options.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </NativeSelect>
          ))}
        </div>
      )}
    </div>
  );
}
