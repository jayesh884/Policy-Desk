import Link from "next/link";
import { FileSpreadsheet, Gift, MessageCircle, PartyPopper } from "lucide-react";
import { requireAdmin } from "@/lib/auth/admin";
import { Badge, Card } from "@/components/ui/primitives";
import { EmptyState, PageHeader, Pagination } from "@/components/ui/misc";
import { FilterBar } from "@/components/filter-bar";
import { CopyButton } from "@/components/copy-button";
import { BENEFIT_PERIODS, benefitKey, loadBenefitList } from "@/lib/services/benefits";
import { Button } from "@/components/ui/button";
import { BenefitPageTick, BenefitSelectionBar, BenefitTick } from "@/components/benefits/benefit-selection";
import { benefitText, whatsappLink } from "@/lib/services/share-text";
import { planName } from "@/lib/lic-plans";
import { todayIst } from "@/lib/utils/policy-status";
import { formatDate, formatINR } from "@/lib/utils/format";
import { buildHref, pageParam } from "@/lib/utils/search";
import { cn } from "@/lib/utils/cn";

export const metadata = { title: "Benefits" };
const PAGE_SIZE = 50;

export default async function BenefitsPage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string; period?: string; q?: string; page?: string }>;
}) {
  const sp = await searchParams;
  const { supabase } = await requireAdmin();
  const today = todayIst();
  const page = pageParam(sp.page);
  const { rows: filtered } = await loadBenefitList(supabase, sp, today);
  const exportQuery = buildHref("", { type: sp.type, period: sp.period, q: sp.q }).replace(/^\?/, "");
  const rows = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const sum = (k: "sb" | "maturity") => filtered.filter((r) => r.kind === k).reduce((a, r) => a + (r.amount ?? 0), 0);
  const cnt = (k: "sb" | "maturity") => filtered.filter((r) => r.kind === k).length;

  return (
    <>
      <PageHeader
        title="Survival benefits & maturities"
        description="Money coming to your customers — survival-benefit installments and policy maturities, from the agent app (LIC data)."
        actions={
          <>
            <Button variant="outline" asChild>
              <a href={`/benefits/export${exportQuery ? `?${exportQuery}` : ""}`} download>
                <FileSpreadsheet /> Export Excel (this view)
              </a>
            </Button>
            <Button variant="outline" asChild>
              <a href="/benefits/export?period=all" download>
                <FileSpreadsheet /> Export all
              </a>
            </Button>
          </>
        }
      />

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: "Survival benefits", value: String(cnt("sb")), cls: "bg-indigo-50 text-indigo-700", icon: Gift },
          { label: "SB amount", value: formatINR(sum("sb"), true), cls: "bg-indigo-50 text-indigo-700", icon: Gift },
          { label: "Maturities", value: String(cnt("maturity")), cls: "bg-violet-50 text-violet-700", icon: PartyPopper },
          { label: "Maturity amount (approx.)", value: formatINR(sum("maturity"), true), cls: "bg-violet-50 text-violet-700", icon: PartyPopper },
        ].map((t) => (
          <Card key={t.label} className="flex items-center gap-3 p-3 sm:p-3.5">
            <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl", t.cls)}>
              <t.icon className="h-5 w-5" />
            </span>
            <span className="min-w-0">
              <span className="tabular block truncate text-lg font-bold leading-tight text-slate-900">{t.value}</span>
              <span className="block text-xs leading-tight text-slate-500">{t.label}</span>
            </span>
          </Card>
        ))}
      </div>

      <Card className="overflow-hidden">
        <FilterBar
          placeholder="Search name or policy number"
          filters={[
            { name: "type", label: "Survival benefits + maturities", options: [{ value: "sb", label: "Survival benefits only" }, { value: "maturity", label: "Maturities only" }] },
            {
              name: "period",
              label: BENEFIT_PERIODS["365"].label,
              options: Object.entries(BENEFIT_PERIODS)
                .filter(([k]) => k !== "365")
                .map(([value, p]) => ({ value, label: p.label })),
            },
          ]}
        />
        {rows.length ? (
          <>
            <div className="border-t bg-slate-50/60 px-4 py-2 md:px-5">
              <BenefitPageTick items={rows.map((r) => ({ k: benefitKey(r), n: r.policy_number, h: r.customer_name ?? r.policyholder_name }))} />
            </div>
            <ul className="divide-y border-t">
              {rows.map((r) => {
                const days = Math.round((Date.parse(r.date) - Date.parse(today)) / 86400000);
                const name = r.customer_name ?? r.policyholder_name;
                const plan = planName(r);
                return (
                  <li key={benefitKey(r)} className="flex flex-col gap-3 px-4 py-3 transition-colors hover:bg-slate-50/80 sm:flex-row sm:items-center md:px-5">
                    <span className="hidden sm:block">
                      <BenefitTick item={{ k: benefitKey(r), n: r.policy_number, h: name }} />
                    </span>
                    <span
                      className={cn(
                        "flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-xl text-center leading-none",
                        r.kind === "sb" ? "bg-indigo-50 text-indigo-700" : "bg-violet-50 text-violet-700",
                      )}
                    >
                      <span className="tabular text-sm font-bold">{r.date.slice(8, 10)}</span>
                      <span className="text-[9px] font-semibold uppercase">
                        {new Intl.DateTimeFormat("en-IN", { month: "short", timeZone: "UTC" }).format(new Date(`${r.date}T00:00:00Z`))} {r.date.slice(2, 4)}
                      </span>
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-center gap-2">
                        <span className="sm:hidden">
                          <BenefitTick item={{ k: benefitKey(r), n: r.policy_number, h: name }} />
                        </span>
                        {r.customer_id ? (
                          <Link href={`/customers/${r.customer_id}`} className="font-semibold text-slate-900 hover:underline">
                            {name}
                          </Link>
                        ) : (
                          <span className="font-semibold text-slate-900">{name}</span>
                        )}
                        <Badge variant={r.kind === "sb" ? "default" : "info"}>
                          {r.kind === "sb" ? `Survival benefit${r.installment_no ? ` #${r.installment_no}` : ""}` : "Maturity"}
                        </Badge>
                      </p>
                      <p className="tabular mt-0.5 flex flex-wrap items-center gap-x-1 text-xs text-muted-foreground">
                        <Link href={`/policies/${r.policy_id}`} className="font-medium text-indigo-600 hover:underline">
                          {r.policy_number}
                        </Link>
                        <CopyButton value={r.policy_number} label="Copy policy number" className="h-6 w-6" />
                        <span>
                          {r.plan_term_premium_term ?? "—"}
                          {plan ? ` (${plan})` : ""} · {formatDate(r.date)} ·{" "}
                          {days === 0 ? "today" : days > 0 ? `in ${days} days` : `${-days} days ago`}
                          {r.mobile ? ` · ${r.mobile}` : ""}
                        </span>
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-3 sm:justify-end">
                      <span className="tabular text-base font-bold text-slate-900">{r.amount ? formatINR(r.amount, true) : "—"}</span>
                      {r.mobile && (
                        <a
                          href={whatsappLink(benefitText({ kind: r.kind, name, policy_number: r.policy_number, date: r.date, amount: r.amount }), r.mobile)}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`WhatsApp ${name}`}
                          title="Send on WhatsApp"
                          className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700 ring-1 ring-emerald-100 hover:bg-emerald-100"
                        >
                          <MessageCircle className="h-4 w-4" />
                        </a>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
            <Pagination page={page} pageSize={PAGE_SIZE} total={filtered.length} makeHref={(p) => buildHref("/benefits", { ...sp, page: p })} />
          </>
        ) : (
          <EmptyState icon={Gift} title="Nothing in this period" description="Try a longer period or another type." className="border-t" />
        )}
      </Card>
      <BenefitSelectionBar />
    </>
  );
}
