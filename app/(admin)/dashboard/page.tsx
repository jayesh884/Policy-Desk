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
  UserPlus,
  Users,
} from "lucide-react";
import { requireAdmin } from "@/lib/auth/admin";
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/primitives";
import { EmptyState, PageHeader, StatCard } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { CommissionChart, FupByMonthChart, ModeChart } from "@/components/dashboard/charts";
import { addMonths, currentMonthIso, formatDate, formatDateTime, formatINR, formatINRCompact, formatMonth } from "@/lib/utils/format";
import { BATCH_STATUS, IMPORT_TYPE_LABEL } from "@/lib/constants";
import { displayFieldValue } from "@/lib/utils/display";
import { FupBadge } from "@/components/policies/fup-badge";
import { BirthdaysCard, type Birthday } from "@/components/dashboard/birthdays-card";
import { RevertFupButton } from "@/components/policies/revert-fup-button";
import { STATUS_COLUMNS } from "@/lib/services/policy-filters";
import { policyStatus, statusText, STATUS_TONE, type PolicyStatus, type PolicyStatusCode, type StatusPolicy } from "@/lib/utils/policy-status";
import { cn } from "@/lib/utils/cn";
import { loadBenefits } from "@/lib/services/benefits";
import { todayIst } from "@/lib/utils/policy-status";
import { Suspense } from "react";
import { DashboardRangeFilter } from "@/components/dashboard/range-filter";
import { parseRange, rangeStats } from "@/lib/services/dashboard-range";
import { dueDateFromFup } from "@/lib/utils/normalize";

export const metadata = { title: "Dashboard" };

interface Stats {
  total_customers: number;
  total_policies: number;
  unlinked_policies: number;
  overdue_policies: number;
  due_this_month: number;
  due_next_month: number;
  fup_updates_30d: number;
  imports_awaiting: number;
  unmatched_staged: number;
  annualized_premium: number;
  mode_breakdown: { mode: string; count: number }[];
  fup_by_month: { month: string; count: number }[];
  commission_by_month: { month: string; premium: number; commission: number }[];
}

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string }> }) {
  const { supabase, fullName } = await requireAdmin();
  const month = currentMonthIso();
  const range = parseRange(await searchParams);
  const rangeEnd = range ? new Date(Date.parse(`${range.to}T00:00:00Z`) + 86400000).toISOString().slice(0, 10) : null;
  const periodLabel = range ? `${formatDate(range.from)} – ${formatDate(range.to)}` : null;

  const [statsRes, duesRes, importsRes, historyRes, customersRes, requestsRes, birthdaysRes] = await Promise.all([
    supabase.rpc("dashboard_stats"),
    supabase
      .from("policies")
      .select("id, policy_number, policyholder_name, first_unpaid_premium, payment_mode, premium_amount, date_of_commencement")
      .gte("first_unpaid_premium", range ? `${range.from.slice(0, 7)}-01` : month)
      .lte("first_unpaid_premium", range ? `${range.to.slice(0, 7)}-01` : addMonths(month, 1))
      .or(`maturity_date.is.null,maturity_date.gt.${todayIst()}`)
      .is("manual_status", null)
      .order("first_unpaid_premium", { ascending: true })
      .limit(range ? 400 : 8),
    supabase
      .from("import_batches")
      .select("id, import_type, original_filename, status, uploaded_at, total_records, reporting_period")
      .gte("uploaded_at", range?.from ?? "1900-01-01")
      .lt("uploaded_at", rangeEnd ?? "2999-01-01")
      .order("uploaded_at", { ascending: false })
      .limit(5),
    supabase
      .from("policy_update_history")
      .select("id, previous_value, new_value, updated_at, policy_id, policies(policy_number, policyholder_name)")
      .eq("field_name", "policy.first_unpaid_premium")
      .gte("updated_at", range?.from ?? "1900-01-01")
      .lt("updated_at", rangeEnd ?? "2999-01-01")
      .order("updated_at", { ascending: false })
      .limit(6),
    supabase.from("customers").select("id, full_name, updated_at").order("updated_at", { ascending: false }).limit(5),
    supabase
      .from("fup_update_requests")
      .select("id, status, from_fup, to_fup, created_at, payment_date, policies(id, policy_number, first_unpaid_premium), customers(id, full_name)")
      .in("status", ["APPLIED", "PENDING"])
      .gte("created_at", range?.from ?? new Date(Date.now() - 30 * 86400000).toISOString())
      .lt("created_at", rangeEnd ?? "2999-01-01")
      .order("created_at", { ascending: false })
      .limit(8),
    supabase.rpc("upcoming_birthdays", { p_days: 30 }),
  ]);
  const selfUpdates = requestsRes.data ?? [];
  // With a period: only premiums whose due date (F.U.P. month + D.O.C. day) falls inside it.
  const dueList = range
    ? (duesRes.data ?? [])
        .filter((p) => {
          const d = dueDateFromFup(p.first_unpaid_premium, p.date_of_commencement);
          return !!d && d >= range.from && d <= range.to;
        })
        .slice(0, 8)
    : duesRes.data ?? [];

  const ranged = range ? await rangeStats(supabase, range) : null;

  // LIC-rule status of every policy (computed, not stored).
  const statusCounts: Record<string, number> = ranged ? ranged.statusCounts : {};
  for (let from = 0; !ranged; from += 1000) {
    const { data: page } = await supabase.from("policies").select(STATUS_COLUMNS).range(from, from + 999);
    for (const p of (page ?? []) as unknown as StatusPolicy[]) {
      const code = policyStatus(p).code;
      statusCounts[code] = (statusCounts[code] ?? 0) + 1;
    }
    if (!page || page.length < 1000) break;
  }
  const attention = (statusCounts.GRACE ?? 0) + (statusCounts.LAPSED ?? 0) + (statusCounts.PAID_UP ?? 0);

  const today = todayIst();
  const yearAhead = `${Number(today.slice(0, 4)) + 1}${today.slice(4)}`;
  const benefits = await loadBenefits(supabase, { from: range?.from ?? today, to: range?.to ?? yearAhead, kinds: ["sb", "maturity"] });
  const benefitWhen = periodLabel ? `in ${periodLabel}` : "in the next 12 months";
  const upcomingSb = benefits.filter((b) => b.kind === "sb");
  const upcomingMat = benefits.filter((b) => b.kind === "maturity");

  const s = (ranged ? ranged.stats : statsRes.data ?? null) as Stats | null;
  const firstName = fullName.split(" ")[0];

  return (
    <>
      <PageHeader
        title={`Welcome, ${firstName}`}
        description="Overview of your customers, policies and imports"
        actions={
          <>
            <Button variant="outline" asChild>
              <Link href="/">
                <Home /> Back to home
              </Link>
            </Button>
            <Button variant="outline" asChild>
              <Link href="/customers/new">
                <UserPlus /> Add customer
              </Link>
            </Button>
            <Button asChild>
              <Link href="/imports/premium-due">
                <FileText /> Upload due list
              </Link>
            </Button>
          </>
        }
      />

      <Suspense fallback={null}>
        <DashboardRangeFilter />
      </Suspense>

      {statsRes.error && (
        <Card className="mb-6 border-red-200 bg-red-50 p-4 text-sm text-red-700">
          Could not load statistics: {statsRes.error.message}. Check that the database migration has been applied.
        </Card>
      )}

      {selfUpdates.length > 0 && (
        <Card className="mb-4 overflow-hidden border-sky-200">
          <div className="flex items-center gap-3 border-b border-sky-100 bg-sky-50 px-4 py-3 md:px-5">
            <BellRing className="h-5 w-5 shrink-0 text-sky-600" />
            <p className="min-w-0 flex-1 text-sm text-sky-900">
              <strong>{selfUpdates.length}</strong> premium{selfUpdates.length === 1 ? "" : "s"} marked paid by customers {periodLabel ? `in ${periodLabel}` : "in the last 30 days"}. F.U.P. has
              already moved — move it back if LIC has not received the payment.
            </p>
            <Link href="/fup-requests" className="shrink-0 text-sm font-semibold text-sky-700 hover:underline">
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
                      <Link href={`/policies/${pol?.id}`} className="text-indigo-600 hover:underline">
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
        <StatCard label={range ? "Customers (new policies)" : "Customers"} value={s?.total_customers ?? "—"} icon={Users} href="/customers" />
        <StatCard
          label={range ? "Policies started" : "Policies"}
          value={s?.total_policies ?? "—"}
          hint={s?.unlinked_policies ? `${s.unlinked_policies} not linked to a customer` : undefined}
          icon={ScrollText}
          href="/policies"
        />
        <StatCard
          label={range ? "Premiums due in period" : "Due this month"}
          value={s?.due_this_month ?? "—"}
          hint={s ? (range ? `${s.due_next_month} overdue from before` : `${s.due_next_month} next month`) : undefined}
          icon={CalendarClock}
          href="/dues"
          tone="warning"
        />
        <StatCard
          label="Needs follow-up"
          value={attention}
          hint={`${statusCounts.GRACE ?? 0} grace · ${statusCounts.LAPSED ?? 0} lapsed · ${statusCounts.PAID_UP ?? 0} paid-up`}
          icon={AlertTriangle}
          href="/policies?status=attention"
          tone="danger"
        />
        <StatCard
          label={range ? "F.U.P. updates in period" : "F.U.P. updates · 30 days"}
          value={s?.fup_updates_30d ?? "—"}
          icon={History}
          href="/fup-history"
          tone="success"
        />
        <StatCard
          label={range ? "Imports in period" : "Pending imports"}
          value={s?.imports_awaiting ?? "—"}
          hint={range ? "Files uploaded" : s?.unmatched_staged ? `${s.unmatched_staged} new / unmatched rows` : "Awaiting approval"}
          icon={FolderClock}
          href="/imports?status=STAGED"
          tone={s?.imports_awaiting ? "warning" : "default"}
        />
        <StatCard
          label={range ? "Annualised premium (new)" : "Annualised premium"}
          value={s ? formatINRCompact(s.annualized_premium) : "—"}
          hint={s ? `${formatINR(s.annualized_premium, true)} per year` : "Yearly premium value"}
          icon={IndianRupee}
          href="/policies"
        />
        <StatCard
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
        />
      </div>

      <Card className="mt-4">
        <CardHeader className="pb-3">
          <CardTitle>Policy status (LIC rules){range ? " · policies started in period" : ""}</CardTitle>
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
                <span className="tabular block text-xl font-bold leading-tight">{statusCounts[code] ?? 0}</span>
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
                <span className="tabular block text-xl font-bold leading-tight">{statusCounts[code] ?? 0}</span>
                <span className="block text-xs font-medium">{code === "MARKED_CLOSED" ? "Closed (marked)" : statusText({ code } as PolicyStatus).label}</span>
              </Link>
            ))}
          </div>
        </CardContent>
      </Card>

      <div className="mt-6 grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle>Policies by F.U.P. month</CardTitle>
            <CardDescription className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-rose-400" /> Overdue
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-amber-500" /> This month
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-indigo-500" /> Upcoming
              </span>
            </CardDescription>
          </CardHeader>
          <CardContent>
            <FupByMonthChart data={s?.fup_by_month ?? []} currentMonth={month.slice(0, 7)} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Payment modes</CardTitle>
            <CardDescription>{range ? "Policies started in the period, by premium frequency" : "Share of policies by premium frequency"}</CardDescription>
          </CardHeader>
          <CardContent>
            <ModeChart data={s?.mode_breakdown ?? []} />
          </CardContent>
        </Card>
      </div>

      <div className="mt-6 grid gap-4 xl:grid-cols-2">
        {(
          [
            ["sb", "Upcoming survival benefits", upcomingSb, Gift, "bg-indigo-50 text-indigo-700"],
            ["maturity", "Upcoming maturities", upcomingMat, PartyPopper, "bg-violet-50 text-violet-700"],
          ] as const
        ).map(([kind, title, list, Icon, tone]) => (
          <Card key={kind}>
            <CardHeader className="flex-row items-start justify-between gap-3 space-y-0">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Icon className="h-[18px] w-[18px] text-indigo-500" /> {title}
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
                          <span className="text-sm font-bold">{b.date.slice(8, 10)}</span>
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
        <BirthdaysCard birthdays={(birthdaysRes.data ?? []) as Birthday[]} />
        <Card>
          <CardHeader className="flex-row items-start justify-between gap-3 space-y-0">
            <div>
              <CardTitle>Upcoming premium dues</CardTitle>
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

        <Card>
          <CardHeader className="flex-row items-start justify-between gap-3 space-y-0">
            <div>
              <CardTitle>Recent imports</CardTitle>
              <CardDescription>Latest uploaded files</CardDescription>
            </div>
            <Button variant="ghost" size="sm" asChild>
              <Link href="/imports">History</Link>
            </Button>
          </CardHeader>
          <CardContent className="px-0 pb-2 md:px-0">
            {importsRes.data?.length ? (
              <ul className="divide-y">
                {importsRes.data.map((b) => (
                  <li key={b.id}>
                    <Link href={`/imports/${b.id}`} className="flex items-center gap-3 px-4 py-2.5 hover:bg-muted/50 md:px-5">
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

        <Card>
          <CardHeader className="flex-row items-start justify-between gap-3 space-y-0">
            <div>
              <CardTitle>F.U.P. updates</CardTitle>
              <CardDescription>Most recent changes</CardDescription>
            </div>
            <Button variant="ghost" size="sm" asChild>
              <Link href="/fup-history">View all</Link>
            </Button>
          </CardHeader>
          <CardContent className="px-0 pb-2 md:px-0">
            {historyRes.data?.length ? (
              <ul className="divide-y">
                {historyRes.data.map((h) => {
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
                          <span className="font-medium">{displayFieldValue("first_unpaid_premium", h.new_value)}</span>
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

        <Card>
          <CardHeader>
            <CardTitle>Commission trend</CardTitle>
            <CardDescription>From imported commission bills (last 12 months)</CardDescription>
          </CardHeader>
          <CardContent>
            <CommissionChart data={s?.commission_by_month ?? []} />
          </CardContent>
        </Card>
      </div>

      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Recently updated customers</CardTitle>
        </CardHeader>
        <CardContent className="px-0 pb-2 md:px-0">
          {customersRes.data?.length ? (
            <ul className="divide-y">
              {customersRes.data.map((c) => (
                <li key={c.id}>
                  <Link href={`/customers/${c.id}`} className="flex items-center justify-between px-4 py-2.5 text-sm hover:bg-muted/50 md:px-5">
                    <span className="font-medium">{c.full_name}</span>
                    <span className="text-xs text-muted-foreground">{formatDateTime(c.updated_at)}</span>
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
