/**
 * Search terms are interpolated into PostgREST `or=(...)` filters, so they are
 * restricted to characters that cannot alter the filter syntax.
 */
export function sanitizeSearch(q: string | undefined | null): string {
  return (q ?? "")
    .replace(/[^A-Za-z0-9 .\-@]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 60);
}

export function pageParam(v: string | undefined): number {
  const n = Number(v);
  return Number.isInteger(n) && n > 0 && n < 100000 ? n : 1;
}

export function buildHref(base: string, params: Record<string, string | number | undefined | null>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== "") sp.set(k, String(v));
  const s = sp.toString();
  return s ? `${base}?${s}` : base;
}
