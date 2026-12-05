"use client";

import { useSafeTransition } from "@/lib/hooks/use-safe-transition";
import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { AlertTriangle, CalendarCheck2, CalendarClock, CheckCircle2, Clock3, History, Loader2, ScrollText, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Badge, Card, CardContent } from "@/components/ui/primitives";
import { EmptyState, Field } from "@/components/ui/misc";
import { cn } from "@/lib/utils/cn";
import { currentMonthIso, formatDate, formatINR, formatMonth } from "@/lib/utils/format";
import { dueDateFromFup, nextFupMonth } from "@/lib/utils/normalize";
import { FLAG_LABEL } from "@/lib/constants";
import { PORTAL_DICT, type Lang, type PortalDict } from "@/lib/i18n/portal";
import type { CurrentValue, PolicyValues } from "@/lib/policy-values";
import { submitFupRequestAction } from "../actions";
import { CopyButton } from "@/components/copy-button";
import { PremiumCalendar } from "@/components/policies/premium-calendar";
import { Celebration } from "@/components/portal/celebration";
import { DatePicker } from "@/components/ui/date-picker";
import { isManualStatus, STATUS_TONE, type PolicyStatus } from "@/lib/utils/policy-status";

function statusDetail(s: PolicyStatus, t: (typeof PORTAL_DICT)["en"]): string | null {
  const d = (v: string | null) => (v ? formatDate(v) : "—");
  switch (s.code) {
    case "INFORCE":
      return t.stDetail.INFORCE(d(s.dueDate));
    case "GRACE":
      return t.stDetail.GRACE(d(s.dueDate), d(s.graceEnd));
    case "LAPSED":
      return t.stDetail.LAPSED(d(s.dueDate), s.revivalOpen ? d(s.revivalUntil) : null);
    case "PAID_UP":
      return t.stDetail.PAID_UP(s.revivalOpen ? d(s.revivalUntil) : null);
    case "CLOSED":
      return t.stDetail.CLOSED(s.paidUpValue);
    case "FULLY_PAID":
      return t.stDetail.FULLY_PAID();
    case "MATURED":
      return t.stDetail.MATURED();
    default:
      return null;
  }
}

/** Paid up: no premium due at all, or the F.U.P. is after the current month. */
function isPaidUp(p: PortalPolicy, month: string): boolean {
  // Surrendered / death claim / closed: nothing to celebrate.
  if (isManualStatus(p.lic_status.code)) return false;
  if (p.no_premium_due && !p.first_unpaid_premium) return true;
  return !!p.first_unpaid_premium && p.first_unpaid_premium > month;
}

export interface TimelineEntry {
  at: string;
  kind: "dueList" | "commission" | "agent" | "customer" | "master" | "correction" | "rejected";
  from: string | null;
  to: string | null;
  note?: string | null;
}

/** Values the agent switched on: maturity, bonus, surrender value, loan with interest. */
function PolicyValuesSection({ values, t }: { values: PolicyValues; t: PortalDict }) {
  const items: { label: string; amount: number; sub: string | null; loan?: CurrentValue }[] = [];
  if (values.MATURITY) items.push({ label: t.maturityAmount, amount: values.MATURITY.amount, sub: values.MATURITY.as_on ? t.asOn(formatDate(values.MATURITY.as_on)) : null });
  if (values.BONUS) items.push({ label: t.bonus, amount: values.BONUS.amount, sub: values.BONUS.as_on ? t.asOn(formatDate(values.BONUS.as_on)) : null });
  if (values.SURRENDER) items.push({ label: t.surrenderValue, amount: values.SURRENDER.amount, sub: values.SURRENDER.as_on ? t.asOn(formatDate(values.SURRENDER.as_on)) : null });
  if (values.LOAN) items.push({ label: t.loan, amount: values.LOAN.amount, sub: null, loan: values.LOAN });
  if (!items.length) return null;
  return (
    <section className="mt-5 border-t border-slate-100 pt-4">
      <h3 className="text-sm font-semibold text-slate-900">{t.valuesTitle}</h3>
      <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
        {items.map((i) => (
          <div key={i.label} className="rounded-lg border border-slate-200 bg-white p-3.5">
            <p className="text-xs font-medium text-slate-500">{i.loan ? t.loanAmount : i.label}</p>
            <p className="tabular mt-1 text-lg font-semibold tracking-tight text-slate-900">{formatINR(i.amount)}</p>
            {i.sub && <p className="mt-0.5 text-xs text-slate-500">{i.sub}</p>}
            {i.loan && (
              <dl className="mt-1.5 space-y-0.5 text-xs text-slate-500">
                <div>
                  {t.loanDate}: <span className="font-medium text-slate-800">{formatDate(i.loan.loan_date)}</span>
                </div>
                <div>
                  {t.interestTill(formatDate(i.loan.as_on))}: <span className="font-medium text-slate-800">{formatINR(i.loan.interest_amount ?? 0)}</span>
                </div>
              </dl>
            )}
          </div>
        ))}
      </div>
      <p className="mt-2 text-[11px] leading-relaxed text-slate-400">{t.valuesNote}</p>
    </section>
  );
}

export interface PortalPolicy {
  key: string;
  policy_number: string;
  policyholder_name: string;
  plan_term_premium_term: string | null;
  plan_number: string | null;
  policy_term: number | null;
  premium_paying_term: number | null;
  sum_assured: number | null;
  premium_amount: number | null;
  payment_mode: string | null;
  first_unpaid_premium: string | null;
  date_of_commencement: string | null;
  next_due_date: string | null;
  due_list_month: string | null;
  due_list_installments: number | null;
  due_list_total_premium: number | null;
  due_list_flag: string | null;
  maturity_date: string | null;
  no_premium_due: boolean;
  plan_name: string | null;
  nominee: string | null;
  sb: { count: number; total: number; next: { date: string; amount: number } | null } | null;
  /** Maturity / bonus / surrender / loan the agent chose to show. */
  values: PolicyValues;
  lic_status: PolicyStatus;
  pending: { created_at: string; to_fup: string } | null;
  lastRejected: { reason: string; kind: "rejected" | "reverted" } | null;
  timeline: TimelineEntry[];
}

function LicLogo({ className }: { className?: string }) {
  return <Image src="/insurers/lic.webp" alt="LIC of India" width={324} height={160} className={cn("h-auto w-auto object-contain", className)} />;
}

export function PolicyViewer({ policies, lang }: { policies: PortalPolicy[]; lang: Lang }) {
  const t = PORTAL_DICT[lang];
  const [active, setActive] = useState(0);
  const [showNext, setShowNext] = useState(false);
  const [paymentDate, setPaymentDate] = useState("");
  const [note, setNote] = useState("");
  const [sending, startSend] = useSafeTransition();
  const router = useRouter();
  useEffect(() => {
    setShowNext(false);
    setNote("");
    setPaymentDate("");
  }, [active]);

  // Party poppers the first time each paid-up policy is shown on this visit.
  const celebrated = useRef(new Set<string>());
  const [fireKey, setFireKey] = useState<string | null>(null);
  useEffect(() => {
    const cur = policies[Math.min(active, policies.length - 1)];
    if (!cur || celebrated.current.has(cur.key) || !isPaidUp(cur, currentMonthIso())) return;
    // Mark inside the timer so a cancelled run (e.g. React strict-mode re-run) can fire again.
    const t = window.setTimeout(() => {
      celebrated.current.add(cur.key);
      setFireKey(`${cur.key}:${Date.now()}`);
    }, 350);
    return () => window.clearTimeout(t);
  }, [active, policies]);

  if (!policies.length) {
    return (
      <Card>
        <EmptyState icon={ScrollText} title={t.noPolicies} description={t.contactAgent} />
      </Card>
    );
  }
  const p = policies[Math.min(active, policies.length - 1)];
  const month = currentMonthIso();
  const matured = !!p.maturity_date && p.maturity_date <= new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 10);
  // Surrendered / death claim / closed (marked by the agent): no premium either.
  const marked = isManualStatus(p.lic_status.code);
  // Matured policies have no premium left: show "Matured" instead of an F.U.P.
  const noPremium = (p.no_premium_due && !p.first_unpaid_premium) || matured || marked || p.lic_status.code === "FULLY_PAID";
  const overdue = !noPremium && p.first_unpaid_premium !== null && p.first_unpaid_premium < month;
  const thisMonth = !noPremium && p.first_unpaid_premium === month;
  const recentDueList = p.due_list_month && p.due_list_month >= month.slice(0, 4) + "-01-01";
  const mode = p.payment_mode ? t.modes[p.payment_mode] ?? p.payment_mode : "—";
  const paidUp = isPaidUp(p, month);

  const status = marked
    ? { label: t.stLabel[p.lic_status.code], cls: "bg-red-50 text-red-700 ring-red-100", icon: AlertTriangle }
    : matured
    ? { label: t.stLabel.MATURED, cls: "bg-violet-50 text-violet-700 ring-violet-100", icon: CheckCircle2 }
    : noPremium
    ? { label: t.statusNoPremium, cls: "bg-emerald-50 text-emerald-700 ring-emerald-100", icon: CheckCircle2 }
    : overdue
      ? { label: t.statusOverdue, cls: "bg-rose-50 text-rose-700 ring-rose-100", icon: AlertTriangle }
      : thisMonth
        ? { label: t.statusThisMonth, cls: "bg-amber-50 text-amber-700 ring-amber-100", icon: CalendarClock }
        : { label: t.statusUpToDate, cls: "bg-indigo-50 text-indigo-700 ring-indigo-100", icon: CheckCircle2 };

  // Preview only: what the next due would be once this installment is paid.
  const nextMonth = nextFupMonth(p.first_unpaid_premium, p.payment_mode);
  const nextDate = nextMonth ? dueDateFromFup(nextMonth, p.date_of_commencement) : null;

  return (
    <div className="space-y-4">
      <Celebration fireKey={fireKey} />
      {policies.length > 1 && (
        <div className="-mx-4 overflow-x-auto px-4">
          <div className="flex gap-2" role="tablist">
            {policies.map((x, i) => (
              <button
                key={x.key}
                role="tab"
                aria-selected={i === active}
                onClick={() => setActive(i)}
                className={cn(
                  "shrink-0 rounded-xl border px-3.5 py-2 text-left text-sm transition-colors",
                  i === active ? "border-slate-900 bg-slate-900 text-white" : "border-slate-200 bg-white hover:border-indigo-200",
                )}
              >
                <span className="tabular block font-semibold">{x.policy_number}</span>
                <span className={cn("block text-xs", i === active ? "text-slate-300" : "text-slate-500")}>{x.policyholder_name}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Status / F.U.P. card */}
      <Card className={cn("overflow-hidden", overdue ? "border-rose-200" : thisMonth ? "border-amber-200" : "")}>
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/60 px-4 py-3 md:px-5">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-10 items-center rounded-lg bg-white px-2 ring-1 ring-slate-200">
              <LicLogo className="max-h-7" />
            </span>
            <span className="hidden min-w-0 truncate text-xs font-medium text-slate-500 sm:block">{t.insurer}</span>
          </div>
          <span className={cn("inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ring-1", status.cls)}>
            <status.icon className="h-3.5 w-3.5" /> {status.label}
          </span>
        </div>
        {paidUp && (
          <div key={p.key} className="animate-celebrate-pop flex items-center gap-3 border-b border-emerald-100 bg-gradient-to-r from-emerald-50 via-white to-sky-50 px-4 py-3 md:px-5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-xl shadow-sm shadow-emerald-200" aria-hidden>
              🎉
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-emerald-800">{t.paidTitle}</span>
              <span className="block text-xs text-emerald-700/80">
                {noPremium ? t.noFurtherPremium : t.paidText(formatMonth(p.first_unpaid_premium))}
              </span>
            </span>
            <button
              type="button"
              onClick={() => setFireKey(`${p.key}:${Date.now()}`)}
              className="ml-auto shrink-0 rounded-full px-2 py-1 text-lg transition-transform hover:scale-125 active:scale-95"
              aria-label={t.paidTitle}
              title="🎉"
            >
              🎊
            </button>
          </div>
        )}
        <CardContent className="flex items-start gap-4 pt-4 md:pt-5">
          <div
            className={cn(
              "flex h-12 w-12 shrink-0 items-center justify-center rounded-full",
              marked ? "bg-red-50 text-red-600" : overdue ? "bg-rose-50 text-rose-700" : thisMonth ? "bg-amber-50 text-amber-700" : noPremium ? "bg-emerald-50 text-emerald-700" : "bg-indigo-50 text-indigo-600",
            )}
          >
            {overdue ? <AlertTriangle className="h-6 w-6" /> : <CalendarClock className="h-6 w-6" />}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm text-slate-500">{t.nextDue}</p>
            {noPremium ? (
              <>
                <p className={cn("text-2xl font-semibold", marked ? "text-red-700" : matured ? "text-violet-700" : "text-emerald-700")}>
                  {marked ? t.stLabel[p.lic_status.code] : matured ? `${t.stLabel.MATURED} · ${formatDate(p.maturity_date)}` : t.noPremiumDue}
                </p>
                <p className="text-sm text-slate-500">{t.noFurtherPremium}</p>
              </>
            ) : (
              <>
                <p className="tabular text-3xl font-semibold tracking-tight text-slate-900">{formatMonth(p.first_unpaid_premium)}</p>
                <p className="text-sm text-slate-500">
                  {p.next_due_date ? `${t.dueDate} ${formatDate(p.next_due_date)}` : t.dueDateNA} · {formatINR(p.premium_amount)} ({mode})
                </p>
              </>
            )}
            {overdue && <p className="mt-1 text-sm font-medium text-rose-700">{t.overdue}</p>}
            {thisMonth && <p className="mt-1 text-sm font-medium text-amber-700">{t.dueThisMonth}</p>}

            {!noPremium && p.first_unpaid_premium && (
              <div className="mt-4 rounded-xl border border-dashed border-indigo-200 bg-indigo-50/40 p-3.5">
                {p.pending ? (
                  <p className="flex items-start gap-2 text-sm font-medium text-indigo-800">
                    <Clock3 className="mt-0.5 h-4 w-4 shrink-0" />
                    {t.pendingBanner(formatDate(p.pending.created_at), formatMonth(p.pending.to_fup))}
                  </p>
                ) : !nextMonth ? (
                  <p className="text-sm text-slate-600">{t.singlePremium}</p>
                ) : !showNext ? (
                  <div className="space-y-2">
                    {p.lastRejected && (
                      <p className="flex items-start gap-2 text-xs font-medium text-rose-700">
                        <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />{" "}
                        {p.lastRejected.kind === "reverted" ? t.revertedBanner(p.lastRejected.reason) : t.rejectedBanner(p.lastRejected.reason)}
                      </p>
                    )}
                    <button type="button" onClick={() => setShowNext(true)} className="inline-flex items-center gap-2 text-sm font-semibold text-indigo-700">
                      <CalendarCheck2 className="h-4 w-4" /> {t.reportPaid} →
                    </button>
                  </div>
                ) : (
                  <form
                    className="space-y-3"
                    onSubmit={(e) => {
                      e.preventDefault();
                      startSend(async () => {
                        const res = await submitFupRequestAction({ policyId: p.key, paymentDate, note });
                        if (!res.ok) toast.error(t[res.error]);
                        else {
                          toast.success(`${t.sentOk} (${formatMonth(res.to)})`);
                          setShowNext(false);
                          router.refresh();
                        }
                      });
                    }}
                  >
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{t.reportTitle}</p>
                      <p className="mt-0.5 text-xs text-slate-600">{t.reportHelp(formatMonth(p.first_unpaid_premium), formatMonth(nextMonth))}</p>
                      {nextDate && <p className="mt-1 text-xs text-slate-500">{t.nextAfterPayment(formatDate(nextDate), formatMonth(nextMonth))}</p>}
                    </div>
                    <div className="grid gap-2 sm:grid-cols-2">
                      <div className="text-xs font-medium text-slate-600">
                        {t.paymentDate}
                        <DatePicker
                          value={paymentDate}
                          onChange={setPaymentDate}
                          max={new Date().toISOString().slice(0, 10)}
                          locale={{ en: "en-IN", hi: "hi-IN", gu: "gu-IN" }[lang]}
                          todayLabel={t.today}
                          clearLabel={t.clear}
                          placeholder={t.datePlaceholder}
                          ariaLabel={t.paymentDate}
                          className="mt-1"
                          inputClassName="h-10 md:h-10"
                        />
                      </div>
                      <label className="text-xs font-medium text-slate-600">
                        {t.noteLabel}
                        <input
                          value={note}
                          maxLength={300}
                          onChange={(e) => setNote(e.target.value)}
                          className="mt-1 block h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900"
                        />
                      </label>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="submit"
                        disabled={sending}
                        className="inline-flex h-10 items-center gap-2 rounded-lg bg-indigo-600 px-4 text-sm font-semibold text-white disabled:opacity-60"
                      >
                        {sending && <Loader2 className="h-4 w-4 animate-spin" />} {t.sendToAgent}
                      </button>
                      <button type="button" onClick={() => setShowNext(false)} className="h-10 rounded-lg px-3 text-sm font-semibold text-slate-600">
                        {t.cancel}
                      </button>
                    </div>
                    <p className="text-[11px] text-slate-500">{t.agentUpdates}</p>
                  </form>
                )}
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {!noPremium && (
        <Card>
          <CardContent className="pt-4 md:pt-5">
            <PremiumCalendar
              key={p.key}
              lang={lang}
              fup={p.first_unpaid_premium}
              mode={p.payment_mode}
              doc={p.date_of_commencement}
              ppt={p.premium_paying_term}
              noPremiumDue={p.no_premium_due}
            />
          </CardContent>
        </Card>
      )}

      {recentDueList && p.due_list_installments ? (
        <Card>
          <CardContent className="pt-4 text-sm text-slate-700 md:pt-5">
            {t.dueListInfo(formatMonth(p.due_list_month), p.due_list_installments, formatINR(p.due_list_total_premium))}
            {p.due_list_flag && (
              <Badge variant="info" className="ml-2">
                {FLAG_LABEL[p.due_list_flag] ?? p.due_list_flag}
              </Badge>
            )}
          </CardContent>
        </Card>
      ) : null}

      {/* Policy details */}
      <Card>
        <div className="flex items-center justify-between gap-3 px-4 pb-1 pt-4 md:px-5 md:pt-5">
          <h2 className="text-base font-semibold text-slate-900">{t.policyDetails}</h2>
          <LicLogo className="max-h-8" />
        </div>
        <CardContent className="pt-3">
          <dl className="grid grid-cols-2 gap-x-4 gap-y-4 sm:grid-cols-3">
            <Field label={t.policyNumber}>
              <span className="inline-flex items-center gap-0.5">
                <span className="tabular">{p.policy_number}</span>
                <CopyButton value={p.policy_number} label={t.copy} copiedLabel={t.copied} />
              </span>
            </Field>
            <Field label={t.policyholder}>{p.policyholder_name}</Field>
            {p.plan_name && <Field label={t.planName}>{p.plan_name}</Field>}
            <Field label={t.policyStatus} className="col-span-2 sm:col-span-3">
              <span className={cn("inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1", STATUS_TONE[p.lic_status.code])}>
                {t.stLabel[p.lic_status.code]}
              </span>
              {statusDetail(p.lic_status, t) && <span className="mt-1 block text-xs font-normal text-slate-500">{statusDetail(p.lic_status, t)}</span>}
            </Field>
            <Field label={t.planTerm}>
              {p.plan_term_premium_term ?? "—"}
              {p.policy_term && p.plan_number ? (
                <span className="block text-xs font-normal text-slate-500">{t.planYears(p.plan_number, p.policy_term)}</span>
              ) : null}
            </Field>
            <Field label={t.ppt}>{p.premium_paying_term ? `${p.premium_paying_term} ${t.years}` : "—"}</Field>
            <Field label={t.sumAssured}>{formatINR(p.sum_assured, true)}</Field>
            <Field label={t.premium}>{formatINR(p.premium_amount)}</Field>
            <Field label={t.paymentMode}>{mode}</Field>
            <Field label={t.doc}>{formatDate(p.date_of_commencement)}</Field>
            <Field label={t.maturity}>{formatDate(p.maturity_date)}</Field>
            {p.nominee && <Field label={t.nominee}>{p.nominee}</Field>}
            {p.sb && (
              <Field label={t.nextSb} className="col-span-2 sm:col-span-1">
                {p.sb.next ? `${formatINR(p.sb.next.amount, true)} · ${formatDate(p.sb.next.date)}` : "—"}
                <span className="block text-xs font-normal text-slate-500">{t.sbSummary(p.sb.count, formatINR(p.sb.total, true))}</span>
              </Field>
            )}
            <Field label={t.fup}>{marked ? t.stLabel[p.lic_status.code] : matured ? t.stLabel.MATURED : noPremium ? t.noPremiumDue : formatMonth(p.first_unpaid_premium)}</Field>
          </dl>
          <PolicyValuesSection values={p.values} t={t} />
          <p className="mt-5 text-xs leading-relaxed text-slate-500">{t.disclaimer}</p>
        </CardContent>
      </Card>

      {/* Recent F.U.P. updates — imports, agent updates and confirmed customer reports */}
      <Card>
        <div className="flex items-center gap-2 px-4 pb-1 pt-4 md:px-5 md:pt-5">
          <History className="h-4 w-4 text-indigo-500" />
          <h2 className="text-base font-semibold text-slate-900">{t.recentUpdates}</h2>
        </div>
        <CardContent className="pt-3">
          {p.timeline.length === 0 ? (
            <p className="text-sm text-slate-500">{t.noUpdates}</p>
          ) : (
            <ol className="relative space-y-4 border-l border-slate-200 pl-5">
              {p.timeline.map((e, i) => {
                const label = {
                  dueList: t.srcDueList,
                  commission: t.srcCommission,
                  agent: t.srcAgent,
                  customer: t.srcCustomer,
                  master: t.srcMaster,
                  correction: t.srcCorrection,
                  rejected: t.srcRejected,
                }[e.kind];
                const dot = e.kind === "rejected" ? "bg-rose-500" : e.kind === "dueList" ? "bg-sky-500" : e.kind === "customer" || e.kind === "commission" ? "bg-emerald-500" : "bg-indigo-500";
                return (
                  <li key={i} className="relative">
                    <span className={cn("absolute -left-[25px] top-1.5 h-2.5 w-2.5 rounded-full ring-4 ring-white", dot)} />
                    <p className="text-sm font-semibold text-slate-900">{label}</p>
                    <p className="text-xs text-slate-500">
                      {formatDate(e.at)} · F.U.P. {formatMonth(e.from)} → {formatMonth(e.to)}
                      {e.note ? ` · ${e.note}` : ""}
                    </p>
                  </li>
                );
              })}
            </ol>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
