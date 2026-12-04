import Link from "next/link";
import { Baby, ClipboardList, FileCheck2, FilePen, Phone, Send, UserRound, Users } from "lucide-react";
import { requireAdmin } from "@/lib/auth/admin";
import { Card } from "@/components/ui/primitives";
import { EmptyState, PageHeader, Pagination } from "@/components/ui/misc";
import { FilterBar } from "@/components/filter-bar";
import { KpiCard } from "@/components/dashboard/kpi";
import { BlankFormButton, LeadRowMenu, NewLeadButton } from "@/components/leads/lead-list-actions";
import { STATUS_STYLE } from "@/lib/leads/status";
import { formatDateTime } from "@/lib/utils/format";
import { buildHref, pageParam, sanitizeSearch } from "@/lib/utils/search";
import { cn } from "@/lib/utils/cn";
import type { LeadStatus } from "@/lib/leads/schema";

export const metadata = { title: "Leads" };
const PAGE_SIZE = 30;
const STATUSES: LeadStatus[] = ["DRAFT", "COMPLETED", "EXPORTED", "CONVERTED"];

export default async function LeadsPage({ searchParams }: { searchParams: Promise<{ q?: string; kind?: string; status?: string; page?: string }> }) {
  const sp = await searchParams;
  const { supabase } = await requireAdmin();
  const q = sanitizeSearch(sp.q);
  const page = pageParam(sp.page);
  const kind = sp.kind === "ADULT" || sp.kind === "CHILD" ? sp.kind : null;
  const status = STATUSES.includes(sp.status as LeadStatus) ? (sp.status as LeadStatus) : null;

  let query = supabase
    .from("leads")
    .select("id, kind, status, display_name, mobile, updated_at, customer_id", { count: "exact" })
    .order("updated_at", { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (kind) query = query.eq("kind", kind);
  if (status) query = query.eq("status", status);
  if (q) query = /^\d+$/.test(q) ? query.ilike("mobile", `%${q}%`) : query.ilike("display_name", `%${q}%`);

  const counts = await Promise.all(STATUSES.map((s) => supabase.from("leads").select("id", { count: "exact", head: true }).eq("status", s)));
  const { data: leads, count, error } = await query;
  const n = (s: LeadStatus) => counts[STATUSES.indexOf(s)].count ?? 0;

  return (
    <>
      <PageHeader
        title="Leads"
        description="Proposal details collected while onboarding new customers (LIC Form 300 / 360)."
        actions={
          <>
            <BlankFormButton className="h-11" />
            <NewLeadButton className="h-11" />
          </>
        }
      />

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard label="Drafts" value={n("DRAFT")} hint="Still being filled" icon={FilePen} href={buildHref("/leads", { status: "DRAFT" })} tone="amber" />
        <KpiCard label="Completed" value={n("COMPLETED")} hint="All answers filled" icon={FileCheck2} href={buildHref("/leads", { status: "COMPLETED" })} tone="emerald" />
        <KpiCard label="Exported" value={n("EXPORTED")} hint="PDF created" icon={Send} href={buildHref("/leads", { status: "EXPORTED" })} tone="blue" />
        <KpiCard label="Converted" value={n("CONVERTED")} hint="Now a customer" icon={Users} href={buildHref("/leads", { status: "CONVERTED" })} tone="teal" />
      </div>

      <Card className="overflow-hidden">
        <div className="h-1 bg-gradient-to-r from-blue-500 via-teal-500 to-pink-500" />
        <FilterBar
          placeholder="Search name or mobile"
          filters={[
            { name: "kind", label: "Adult & child", options: [{ value: "ADULT", label: "Adult" }, { value: "CHILD", label: "Child" }] },
            { name: "status", label: "All statuses", options: STATUSES.map((s) => ({ value: s, label: STATUS_STYLE[s].label })) },
          ]}
        />
        {error ? (
          <p className="p-6 text-sm text-destructive">{error.message}. Run the leads migration (supabase/migrations/20261204000025_leads.sql).</p>
        ) : leads?.length ? (
          <>
            <ul className="divide-y border-t">
              {leads.map((l) => {
                const st = STATUS_STYLE[l.status as LeadStatus];
                const child = l.kind === "CHILD";
                return (
                  <li key={l.id} className="flex items-center gap-2 pr-2 md:pr-3">
                    <Link href={`/leads/${l.id}`} className="flex min-w-0 flex-1 items-center gap-3 py-3 pl-4 hover:bg-muted/40 md:pl-5">
                      <span
                        className={cn(
                          "flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br text-white",
                          child ? "from-pink-500 to-rose-500" : "from-blue-500 to-blue-600",
                        )}
                      >
                        {child ? <Baby className="h-5 w-5" /> : <UserRound className="h-5 w-5" />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{l.display_name || <span className="text-neutral-400">Unnamed lead</span>}</span>
                        <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                          <span className={cn("rounded px-1.5 py-px font-medium ring-1", child ? "bg-pink-50 text-pink-700 ring-pink-200" : "bg-blue-50 text-blue-700 ring-blue-200")}>
                            {child ? "Child" : "Adult"}
                          </span>
                          {l.mobile && (
                            <span className="inline-flex items-center gap-0.5">
                              <Phone className="h-3 w-3" /> {l.mobile}
                            </span>
                          )}
                          <span>{formatDateTime(l.updated_at)}</span>
                        </span>
                      </span>
                      <span className={cn("hidden shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 sm:inline", st.cls)}>{st.label}</span>
                    </Link>
                    <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 sm:hidden", st.cls)}>{st.label}</span>
                    <LeadRowMenu id={l.id} name={l.display_name} />
                  </li>
                );
              })}
            </ul>
            <Pagination page={page} pageSize={PAGE_SIZE} total={count ?? 0} makeHref={(p) => buildHref("/leads", { ...sp, page: p })} />
          </>
        ) : (
          <EmptyState
            icon={ClipboardList}
            title={q || kind || status ? "No leads match" : "No leads yet"}
            description="Tap “Create New Lead” when a new customer wants a policy."
            action={<NewLeadButton size="sm" />}
            className="border-t"
          />
        )}
      </Card>
    </>
  );
}
