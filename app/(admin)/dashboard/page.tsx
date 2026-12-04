import Link from "next/link";
import {
  AlertTriangle,
  BellRing,
  CalendarClock,
  FileText,
  FileSpreadsheet,
  FolderClock,
  Gift,
  PartyPopper,
  History,
  Home,
  IndianRupee,
  ReceiptIndianRupee,
  ScrollText,
  ShieldCheck,
  Sparkles,
  UserPlus,
  Users,
  Wallet,
} from "lucide-react";
import { requireAdmin } from "@/lib/auth/admin";
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/primitives";
import { EmptyState } from "@/components/ui/misc";
import { Initials, KpiCard, KpiTile, PanelBar, PanelTitle } from "@/components/dashboard/kpi";
import { NewLeadButton } from "@/components/leads/lead-list-actions";
import { Button } from "@/components/ui/button";
import { CommissionChart, FupByMonthChart, ModeChart } from "@/components/dashboard/charts";
import { addMonths, currentMonthIso, formatDate, formatDateTime, formatINR, formatINRCompact, formatMonth } from "@/lib/utils/format";
import { BATCH_STATUS, IMPORT_TYPE_LABEL } from "@/lib/constants";
import { displayFieldValue } from "@/lib/utils/display";
import { FupBadge } from "@/components/policies/fup-badge";
import { BirthdaysCard, type Birthday } from "@/components/dashboard/birthdays-card";
import { RevertFupButton } from "@/components/policies/revert-fup-button";
import { statusText, STATUS_TONE, type PolicyStatus, type PolicyStatusCode } from "@/lib/utils/policy-status";
import { cn } from "@/lib/utils/cn";
import { Suspense } from "react";
import { DashboardRangeFilter } from "@/components/dashboard/range-filter";
import { parseRange } from "@/lib/services/dashboard-range";
import { loadDashboard } from "@/lib/services/dashboard-data";
import { loadMessageKit } from "@/lib/messages/server";
import { MessageKitProvider } from "@/components/messages/message-kit";

export const metadata = { title: "Dashboard" };


export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string }> }) {
  const { supabase, fullName } = await requireAdmin();
  const sp = await searchParams;
  const range = parseRange(sp);
  const [d, msg] = await Promise.all([loadDashboard(supabase, range), loadMessageKit(supabase)]);
  const kit = { templates: msg.templates, images: msg.images };
  const { month, periodLabel, statusCounts, attention, dueList, selfUpdates, benefitWhen, upcomingSb, upcomingMat } = d;
  const s = d.stats;
  const ranged = range && d.commissionTotal !== null ? { commissionTotal: d.commissionTotal, stats: s! } : null;
  const exportHref = `/dashboard/export${range ? `?from=${range.from}&to=${range.to}` : ""}`;
  const firstName = fullName.split(" ")[0];
  // Greeting and date in India time.
  const now = new Date();
  const hour = Number(new Intl.DateTimeFormat("en-IN", { hour: "numeric", hour12: false, timeZone: "Asia/Kolkata" }).format(now));
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const todayLabel = new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" }).format(now);
  const heroBtn = "border-white/20 bg-white/10 text-white shadow-none hover:border-white/30 hover:bg-white/20 hover:text-white";

  return (
    <>
      <section className="relative mb-5 overflow-hidden rounded-2xl bg-neutral-950 p-5 text-white sm:p-7">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_12%_15%,rgb(59_130_246/0.45),transparent_42%),radial-gradient(circle_at_88%_0%,rgb(20_184_166/0.4),transparent_40%),radial-gradient(circle_at_70%_110%,rgb(244_63_94/0.35),transparent_45%)]"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,rgb(255_255_255/0.05)_1px,transparent_1px),linear-gradient(to_bottom,rgb(255_255_255/0.05)_1px,transparent_1px)] bg-[size:32px_32px] [mask-image:linear-gradient(to_left,black,transparent_75%)]"
        />
        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0">
            <p className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-white/80 ring-1 ring-white/15">
              <Sparkles className="h-3.5 w-3.5 text-amber-300" /> {todayLabel}
            </p>
            <h1 className="mt-3 text-2xl font-semibold tracking-[-0.03em] sm:text-[32px]">
              {greeting}, {firstName}
            </h1>
            <p className="mt-1.5 max-w-xl text-sm text-white/70">
              {s ? (
                <>
                  <strong className="font-semibold text-amber-300">{s.due_this_month}</strong> premium{s.due_this_month === 1 ? "" : "s"} due {range ? "in the period" : "this month"} ·{" "}
                  <strong className="font-semibold text-rose-300">{attention}</strong> need{attention === 1 ? "s" : ""} follow-up ·{" "}
                  <strong className="font-semibold text-teal-300">{s.total_policies}</strong> policies
                </>
              ) : (
                "Overview of your customers, policies and imports"
              )}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <NewLeadButton label="New Lead" className="bg-blue-500 text-white shadow-none hover:bg-blue-400" />
            <Button variant="outline" className={heroBtn} asChild>
              <Link href="/">
                <Home /> Home
              </Link>
            </Button>
            <Button variant="outline" className={heroBtn} asChild>
              <a href={exportHref} download>
                <FileSpreadsheet /> Export Excel{range ? " (period)" : ""}
              </a>
            </Button>
            <Button variant="outline" className={heroBtn} asChild>
              <Link href="/customers/new">
                <UserPlus /> Add customer
              </Link>
            </Button>
            <Button className="bg-white text-neutral-950 shadow-none hover:bg-neutral-200" asChild>
              <Link href="/imports/premium-due">
                <FileText /> Upload due list
              </Link>
            </Button>
          </div>
        </div>
      </section>

      <Suspense fallback={null}>
        <DashboardRangeFilter />
      </Suspense>

      {d.statsError && (
        <Card className="mb-6 border-red-200 bg-red-50 p-4 text-sm text-red-700">
          Could not load statistics: {d.statsError.message}. Check that the database migration has been applied.
        </Card>
      )}

      {selfUpdates.length > 0 && (
        <Card className="mb-4 overflow-hidden border-blue-200">
          <div className="flex items-center gap-3 border-b border-blue-100 bg-blue-50 px-4 py-3 md:px-5">
            <BellRing className="h-5 w-5 shrink-0 text-blue-600" />
            <p className="min-w-0 flex-1 text-sm text-blue-900">
              <strong>{selfUpdates.length}</strong> premium{selfUpdates.length === 1 ? "" : "s"} marked paid by customers {periodLabel ? `in ${periodLabel}` : "in the last 30 days"}. F.U.P. has
              already moved — move it back if LIC has not received the payment.
            </p>
            <Link href="/fup-requests" className="shrink-0 text-sm font-semibold text-blue-700 hover:underline">
              View all →
            </Link>
          </div>
          <ul className="divide-y">
            {selfUpdates.map((r) => {
              const pol = r.policies as unknown as { id: string; policy_number: string; first_unpaid_premium: string | null } | null;
              const cus = r.customers as unknown as { id: string; full_name: string } | null;
              const canRevert = r.status === "APPLIED" && pol?.first_unpaid_premium === r.to_fup;
              return (
                <li key={r.id} className="flex flex-col gap-2 px-4 py-2.5 sm:flex-row sm:items-center md:px-5">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">
                      <Link href={`/customers/${cus?.id}`} className="hover:underline">
                        {cus?.full_name}
                      </Link>
                      {r.status === "PENDING" && <Badge variant="warning" className="ml-2">Waiting for you</Badge>}
                    </p>
                    <p className="tabular text-xs text-muted-foreground">
                      <Link href={`/policies/${pol?.id}`} className="font-medium text-blue-600 hover:underline">
                        {pol?.policy_number}
                      </Link>{" "}
                      · F.U.P. {formatMonth(r.from_fup)} → <span className="font-semibold text-emerald-700">{formatMonth(r.to_fup)}</span> · marked{" "}
                      {formatDateTime(r.created_at)}
                    </p>
                  </div>
                  {canRevert && pol && <RevertFupButton policyId={pol.id} fup={pol.first_unpaid_premium} label="Move back" size="sm" />}
                  {r.status === "PENDING" && (
                    <Button size="sm" variant="outline" asChild>
                      <Link href="/fup-requests?status=PENDING">Review</Link>
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <KpiTile label={range ? "Customers (new policies)" : "Customers"} value={s?.total_customers ?? "—"} hint="Active customer profiles" icon={Users} href="/customers" tone="blue" />
        <KpiTile
          label={range ? "Policies started" : "Policies"}
          value={s?.total_policies ?? "—"}
          hint={s?.unlinked_policies ? `${s.unlinked_policies} not linked to a customer` : "All linked to customers"}
          icon={ScrollText}
          href="/policies"
          tone="teal"
        />
        <KpiTile
          label={range ? "Premiums due in period" : "Due this month"}
          value={s?.due_this_month ?? "—"}
          hint={s ? (range ? `${s.due_next_month} overdue from before` : `${s.due_next_month} next month`) : undefined}
          icon={CalendarClock}
          href="/dues"
          tone="amber"
        />
        <KpiTile
          label="Needs follow-up"
          value={attention}
          hint={`${statusCounts.GRACE ?? 0} grace · ${statusCounts.LAPSED ?? 0} lapsed · ${statusCounts.PAID_UP ?? 0} paid-up`}
          icon={AlertTriangle}
          href="/policies?status=attention"
          tone="rose"
        />
        <KpiCard
          label={range ? "F.U.P. updates in period" : "F.U.P. updates · 30 days"}
          value={s?.fup_updates_30d ?? "—"}
          hint="Premiums recorded as paid"
          icon={History}
          href="/fup-history"
          tone="emerald"
        />
        <KpiCard
          label={range ? "Imports in period" : "Pending imports"}
          value={s?.imports_awaiting ?? "—"}
          hint={range ? "Files uploaded" : s?.unmatched_staged ? `${s.unmatched_staged} new / unmatched rows` : "Awaiting approval"}
          icon={FolderClock}
          href="/imports?status=STAGED"
          tone="orange"
        />
        <KpiCard
          label={range ? "Annualised premium (new)" : "Annualised premium"}
          value={s ? formatINRCompact(s.annualized_premium) : "—"}
          hint={s ? `${formatINR(s.annualized_premium, true)} per year` : "Yearly premium value"}
          icon={IndianRupee}
          href="/policies"
          tone="blue"
        />
        <KpiCard
          label={range ? "Commission in period" : "Commission"}
          value={
            ranged
              ? formatINRCompact(ranged.commissionTotal)
              : s?.commission_by_month.length
                ? formatINRCompact(s.commission_by_month[s.commission_by_month.length - 1].commission)
                : "—"
          }
          hint={
            ranged
              ? `${ranged.stats.commission_by_month.length} bill month(s)`
              : s?.commission_by_month.length
                ? formatMonth(`${s.commission_by_month[s.commission_by_month.length - 1].month}-01`)
                : "No bills yet"
          }
          icon={ReceiptIndianRupee}
          href="/imports/commission"
          tone="pink"
        />
      </div>

      <Card className="mt-4 overflow-hidden">
        <div aria-hidden className="h-1 bg-gradient-to-r from-emerald-500 via-amber-500 to-rose-500" />
        <CardHeader className="pb-3">
          <CardTitle>
            <PanelTitle icon={ShieldCheck} tone="emerald">
              Policy status (LIC rules){range ? " · policies started in period" : ""}
            </PanelTitle>
          </CardTitle>
          <CardDescription>Grace: Monthly 15 days, others 30 · revival within 5 years of F.U.P. · Closed after 5 years unpaid</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-8">
            {(["INFORCE", "GRACE", "LAPSED", "PAID_UP", "CLOSED", "FULLY_PAID", "MATURED", "UNKNOWN"] as PolicyStatusCode[]).map((code) => (
              <Link
                key={code}
                href={`/policies?status=${code}`}
                className={cn("rounded-xl px-3 py-2.5 ring-1 transition-transform hover:-translate-y-0.5", STATUS_TONE[code])}
              >
                <span className="tabular block text-xl font-semibold leading-tight">{statusCounts[code] ?? 0}</span>
                <span className="block text-xs font-medium">{statusText({ code } as PolicyStatus).label}</span>
              </Link>
            ))}
          </div>
          <p className="mb-2 mt-4 text-xs font-semibold uppercase tracking-wide text-red-600">Marked by you</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {(["SURRENDERED", "FP_CHEQUE_DISHONOUR", "DEATH_CLAIM", "MARKED_CLOSED"] as PolicyStatusCode[]).map((code) => (
              <Link
                key={code}
                href={`/policies?status=${code}`}
                className={cn("rounded-xl px-3 py-2.5 ring-1 transition-transform hover:-translate-y-0.5", STATUS_TONE[code])}
              >
                <span className="tabular block text-xl font-semibold leading-tight">{statusCounts[code] ?? 0}</span>
                <span className="block text-xs font-medium">{code === "MARKED_CLOSED" ? "Closed (marked)" : statusText({ code } as PolicyStatus).label}</span>
              </Link>
            ))}
          </div>
        </CardContent>
      </Card>

      <div className="mt-6 grid gap-4 xl:grid-cols-3">
        <Card className="overflow-hidden xl:col-span-2">
          <PanelBar tone="amber" />
          <CardHeader>
            <CardTitle>
              <PanelTitle icon={CalendarClock} tone="amber">
                Policies by F.U.P. month
              </PanelTitle>
            </CardTitle>
            <CardDescription className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-rose-400" /> Overdue
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-amber-500" /> This month
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-blue-500" /> Upcoming
              </span>
            </CardDescription>
          </CardHeader>
          <CardContent>
            <FupByMonthChart data={s?.fup_by_month ?? []} currentMonth={month.slice(0, 7)} />
          </CardContent>
        </Card>
        <Card className="overflow-hidden">
          <PanelBar tone="teal" />
          <CardHeader>
            <CardTitle>
              <PanelTitle icon={Wallet} tone="teal">
                Payment modes
              </PanelTitle>
            </CardTitle>
            <CardDescription>{range ? "Policies started in the period, by premium frequency" : "Share of policies by premium frequency"}</CardDescription>
          </CardHeader>
          <CardContent>
            <ModeChart data={s?.mode_breakdown ?? []} extraQuery={range ? `&date=doc&from=${range.from}&to=${range.to}` : ""} />
          </CardContent>
        </Card>
      </div>

      <div className="mt-6 grid gap-4 xl:grid-cols-2">
        {(
          [
            ["sb", "Upcoming survival benefits", upcomingSb, Gift, "bg-blue-50 text-blue-700 ring-1 ring-blue-100"],
            ["maturity", "Upcoming maturities", upcomingMat, PartyPopper, "bg-teal-50 text-teal-700 ring-1 ring-teal-100"],
          ] as const
        ).map(([kind, title, list, Icon, tone]) => (
          <Card key={kind} className="overflow-hidden">
            <PanelBar tone={kind === "sb" ? "blue" : "teal"} />
            <CardHeader className="flex-row items-start justify-between gap-3 space-y-0">
              <div>
                <CardTitle>
                  <PanelTitle icon={Icon} tone={kind === "sb" ? "blue" : "teal"}>
                    {title}
                  </PanelTitle>
                </CardTitle>
                <CardDescription>
                  {list.length} {benefitWhen} · {formatINRCompact(list.reduce((a, b) => a + (b.amount ?? 0), 0))}
                </CardDescription>
              </div>
              <Button variant="ghost" size="sm" asChild>
                <Link href={`/benefits?type=${kind}`}>View all</Link>
              </Button>
            </CardHeader>
            <CardContent className="px-0 pb-2 md:px-0">
              {list.length ? (
                <ul className="divide-y">
                  {list.slice(0, 6).map((b) => (
                    <li key={`${b.policy_id}-${b.installment_no ?? "m"}`}>
                      <Link href={`/policies/${b.policy_id}`} className="flex items-center gap-3 px-4 py-2.5 hover:bg-muted/50 md:px-5">
                        <span className={cn("tabular flex h-10 w-12 shrink-0 flex-col items-center justify-center rounded-lg text-center leading-none", tone)}>
                          <span className="text-sm font-semibold">{b.date.slice(8, 10)}</span>
                          <span className="text-[9px] font-semibold uppercase">
                            {new Intl.DateTimeFormat("en-IN", { month: "short", timeZone: "UTC" }).format(new Date(`${b.date}T00:00:00Z`))} {b.date.slice(2, 4)}
                          </span>
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium">{b.customer_name ?? b.policyholder_name}</p>
                          <p className="text-xs text-muted-foreground">
                            {b.policy_number}
                            {b.installment_no ? ` · SB #${b.installment_no}` : ""}
                            {b.mobile ? ` · ${b.mobile}` : ""}
                          </p>
                        </div>
                        <span className="tabular shrink-0 text-sm font-semibold">{b.amount ? formatINR(b.amount, true) : "—"}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptyState icon={Icon} title={`Nothing ${benefitWhen}`} />
              )}
            </CardContent>
          </Card>
        ))}
        <MessageKitProvider kit={kit}>
          <BirthdaysCard birthdays={d.birthdays as Birthday[]} />
        </MessageKitProvider>
        <Card className="overflow-hidden">
          <PanelBar tone="amber" />
          <CardHeader className="flex-row items-start justify-between gap-3 space-y-0">
            <div>
              <CardTitle>
                <PanelTitle icon={CalendarClock} tone="amber">
                  Upcoming premium dues
                </PanelTitle>
              </CardTitle>
              <CardDescription>{periodLabel ? `Due ${periodLabel}` : `F.U.P. ${formatMonth(month)} – ${formatMonth(addMonths(month, 1))}`}</CardDescription>
            </div>
            <Button variant="ghost" size="sm" asChild>
              <Link href="/dues">View all</Link>
            </Button>
          </CardHeader>
          <CardContent className="px-0 pb-2 md:px-0">
            {dueList.length ? (
              <ul className="divide-y">
                {dueList.map((p) => (
                  <li key={p.id}>
                    <Link href={`/policies/${p.id}`} className="flex items-center gap-3 px-4 py-2.5 hover:bg-muted/50 md:px-5">
                      <Initials name={p.policyholder_name} tone={p.first_unpaid_premium && p.first_unpaid_premium < month ? "rose" : "amber"} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{p.policyholder_name}</p>
                        <p className="text-xs text-muted-foreground">
                          {p.policy_number} · {p.payment_mode ?? "—"} · {formatINR(p.premium_amount)}
                        </p>
                      </div>
                      <FupBadge fup={p.first_unpaid_premium} />
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState icon={CalendarClock} title="No dues right now" description="Policies with an upcoming F.U.P. appear here." />
            )}
          </CardContent>
        </Card>

        <Card className="overflow-hidden">
          <PanelBar tone="orange" />
          <CardHeader className="flex-row items-start justify-between gap-3 space-y-0">
            <div>
              <CardTitle>
                <PanelTitle icon={FolderClock} tone="orange">
                  Recent imports
                </PanelTitle>
              </CardTitle>
              <CardDescription>Latest uploaded files</CardDescription>
            </div>
            <Button variant="ghost" size="sm" asChild>
              <Link href="/imports">History</Link>
            </Button>
          </CardHeader>
          <CardContent className="px-0 pb-2 md:px-0">
            {d.imports.length ? (
              <ul className="divide-y">
                {d.imports.map((b) => (
                  <li key={b.id}>
                    <Link href={`/imports/${b.id}`} className="flex items-center gap-3 px-4 py-2.5 hover:bg-muted/50 md:px-5">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-orange-50 text-orange-600 ring-1 ring-orange-100">
                        <FileSpreadsheet className="h-4 w-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{b.original_filename}</p>
                        <p className="text-xs text-muted-foreground">
                          {IMPORT_TYPE_LABEL[b.import_type]} · {b.total_records} rows · {formatDateTime(b.uploaded_at)}
                        </p>
                      </div>
                      <Badge variant={BATCH_STATUS[b.status].variant}>{BATCH_STATUS[b.status].label}</Badge>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState
                icon={FileSpreadsheet}
                title="No imports yet"
                description="Start by importing your Excel Master Report."
                action={
                  <Button asChild size="sm">
                    <Link href="/imports/excel">Import master</Link>
                  </Button>
                }
              />
            )}
          </CardContent>
        </Card>

        <Card className="overflow-hidden">
          <PanelBar tone="emerald" />
          <CardHeader className="flex-row items-start justify-between gap-3 space-y-0">
            <div>
              <CardTitle>
                <PanelTitle icon={History} tone="emerald">
                  F.U.P. updates
                </PanelTitle>
              </CardTitle>
              <CardDescription>Most recent changes</CardDescription>
            </div>
            <Button variant="ghost" size="sm" asChild>
              <Link href="/fup-history">View all</Link>
            </Button>
          </CardHeader>
          <CardContent className="px-0 pb-2 md:px-0">
            {d.history.length ? (
              <ul className="divide-y">
                {d.history.map((h) => {
                  const pol = h.policies as unknown as { policy_number: string; policyholder_name: string } | null;
                  return (
                    <li key={h.id}>
                      <Link href={`/policies/${h.policy_id}`} className="flex items-center gap-3 px-4 py-2.5 hover:bg-muted/50 md:px-5">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium">{pol?.policyholder_name}</p>
                          <p className="text-xs text-muted-foreground">
                            {pol?.policy_number} · {formatDateTime(h.updated_at)}
                          </p>
                        </div>
                        <span className="tabular whitespace-nowrap text-sm">
                          <span className="text-muted-foreground">{displayFieldValue("first_unpaid_premium", h.previous_value)}</span>
                          {" → "}
                          <span className="font-medium text-emerald-700">{displayFieldValue("first_unpaid_premium", h.new_value)}</span>
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <EmptyState icon={History} title="No F.U.P. updates yet" description="Approved due-list imports will appear here." />
            )}
          </CardContent>
        </Card>

        <Card className="overflow-hidden">
          <PanelBar tone="pink" />
          <CardHeader>
            <CardTitle>
              <PanelTitle icon={ReceiptIndianRupee} tone="pink">
                Commission trend
              </PanelTitle>
            </CardTitle>
            <CardDescription>From imported commission bills (last 12 months)</CardDescription>
          </CardHeader>
          <CardContent>
            <CommissionChart data={s?.commission_by_month ?? []} />
          </CardContent>
        </Card>
      </div>

      <Card className="mt-6 overflow-hidden">
        <PanelBar tone="blue" />
        <CardHeader>
          <CardTitle>
            <PanelTitle icon={Users} tone="blue">
              Recently updated customers
            </PanelTitle>
          </CardTitle>
        </CardHeader>
        <CardContent>
          {d.customers.length ? (
            <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {d.customers.map((c, i) => (
                <li key={c.id}>
                  <Link
                    href={`/customers/${c.id}`}
                    className="flex items-center gap-3 rounded-lg border border-neutral-200 px-3 py-2.5 text-sm transition-colors hover:border-blue-200 hover:bg-blue-50/40"
                  >
                    <Initials name={c.full_name} tone={(["blue", "teal", "amber", "rose", "emerald", "pink"] as const)[i % 6]} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{c.full_name}</span>
                      <span className="block text-xs text-muted-foreground">{formatDateTime(c.updated_at)}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState icon={Users} title="No customers yet" />
          )}
        </CardContent>
      </Card>
    </>
  );
}
