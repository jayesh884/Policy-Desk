import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, BellRing, CalendarClock, Flag, Gift, History, PartyPopper, Pencil, ReceiptIndianRupee, FileText, ScrollText, ShieldCheck, UserRound } from "lucide-react";
import { requireAdmin } from "@/lib/auth/admin";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle, Table, TBody, TD, TH, THead, TR } from "@/components/ui/primitives";
import { EmptyState, Field, PageHeader } from "@/components/ui/misc";
import { FupBadge } from "@/components/policies/fup-badge";
import { LinkCustomerDialog } from "@/components/policies/link-customer-dialog";
import { formatDate, formatDateTime, formatINR, formatMonth } from "@/lib/utils/format";
import { dueDateFromFup } from "@/lib/utils/normalize";
import { FIELD_LABEL, FLAG_LABEL } from "@/lib/constants";
import { displayFieldValue } from "@/lib/utils/display";
import { ShareActions } from "@/components/share-actions";
import { UpdateFupButton } from "@/components/policies/update-fup-button";
import { FupRequestActions } from "@/components/policies/fup-request-actions";
import { RevertFupButton } from "@/components/policies/revert-fup-button";
import { PolicyStatusBadge } from "@/components/policies/policy-status-badge";
import { planName } from "@/lib/lic-plans";
import { MANUAL_STATUSES, policyStatus, todayIst } from "@/lib/utils/policy-status";
import { ManualStatusButton } from "@/components/policies/manual-status-dialog";
import { cn } from "@/lib/utils/cn";
import { policyShareText, whatsappLink } from "@/lib/services/share-text";
import { CopyButton } from "@/components/copy-button";
import { PremiumCalendar } from "@/components/policies/premium-calendar";
import { PolicyValuesCard } from "@/components/policies/policy-values-card";
import { HeightWeightCard } from "@/components/policies/height-weight-card";
import { VALUE_POLICY_COLS, currentValues, pdfExtras, type ValuePolicyFields } from "@/lib/policy-values";
import { loadValueEntries } from "@/lib/services/policy-values-data";

export const metadata = { title: "Policy" };

export default async function PolicyDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { supabase } = await requireAdmin();

  const { data: p } = await supabase.from("policies").select("*, customers(id, full_name, mobile_number, date_of_birth, address)").eq("id", id).maybeSingle();
  if (!p) notFound();

  const [{ data: history }, { data: dues }, { data: commissions }, { data: pendingReq }, { data: sbRows }] = await Promise.all([
    supabase
      .from("policy_update_history")
      .select("id, field_name, previous_value, new_value, updated_at, update_reason, source_import_id")
      .eq("policy_id", id)
      .order("updated_at", { ascending: false })
      .limit(100),
    supabase
      .from("premium_due_entries")
      .select("id, due_month, fup, flag, installment_premium, installments_due, total_premium, import_batch_id")
      .eq("agency_code", p.agency_code)
      .eq("policy_number", p.policy_number)
      .order("due_month", { ascending: false })
      .limit(24),
    supabase
      .from("commission_entries")
      .select("id, due_date, adjustment_date, premium, commission, reporting_period, batch_label, import_batch_id")
      .eq("agency_code", p.agency_code)
      .eq("policy_number", p.policy_number)
      .order("due_date", { ascending: false })
      .limit(36),
    supabase
      .from("fup_update_requests")
      .select("id, status, from_fup, to_fup, payment_date, note, created_at")
      .eq("policy_id", id)
      .in("status", ["PENDING", "APPLIED"])
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase.from("survival_benefits").select("installment_no, due_date, amount").eq("policy_id", id).order("installment_no"),
  ]);
  const today = todayIst();
  const sb = sbRows ?? [];
  const nextSb = sb.find((s) => s.due_date >= today) ?? null;
  const sbTotal = sb.reduce((a, s) => a + Number(s.amount), 0);
  const sbReceived = sb.filter((s) => s.due_date < today);

  // Maturity / bonus / surrender / loan: this policy's entries, plus the customer's other policies for the PDF dialog.
  const { data: siblings } = p.customer_id
    ? await supabase.from("policies").select(`id, ${VALUE_POLICY_COLS}`).eq("customer_id", p.customer_id)
    : { data: [] };
  const statementPolicies = (siblings ?? []) as unknown as (ValuePolicyFields & { id: string })[];
  const valueEntries = await loadValueEntries(supabase, [...new Set([p.id as string, ...statementPolicies.map((s) => s.id)])]);
  const ownEntries = valueEntries.filter((e) => e.policy_id === p.id);
  const maturityNow = currentValues(p, ownEntries).MATURITY ?? null;

  const customer = p.customers as { id: string; full_name: string; date_of_birth: string | null; mobile_number: string | null; address: string | null } | null;
  const nextDue = dueDateFromFup(p.first_unpaid_premium, p.date_of_commencement);
  const matured = !!p.maturity_date && p.maturity_date <= today;
  // Surrendered / FP cheque dishonour / death claim / closed, marked by the agent.
  const marked = p.manual_status ? MANUAL_STATUSES[p.manual_status as string] ?? null : null;
  // Premium paying term complete (F.U.P. reached D.O.C. + PPT) or single premium.
  const fullyPaid = !matured && !marked && policyStatus(p, today).code === "FULLY_PAID";
  const noDue = matured || !!marked || fullyPaid;

  return (
    <>
      <PageHeader
        title={
          <span className="inline-flex items-center gap-1">
            Policy <span className="tabular">{p.policy_number}</span>
            <CopyButton value={p.policy_number} label="Copy policy number" className="h-8 w-8" />
          </span>
        }
        back={{ href: "/policies", label: "Policy Master" }}
        description={`${p.policyholder_name} · Agency ${p.agency_code}`}
        actions={
          <>
            {!noDue && <UpdateFupButton policyId={p.id} fup={p.first_unpaid_premium} mode={p.payment_mode} doc={p.date_of_commencement} />}
            {(!noDue || fullyPaid) && <RevertFupButton policyId={p.id} fup={p.first_unpaid_premium} />}
            <ManualStatusButton policyId={p.id} current={p.manual_status} note={p.manual_status_note} />
            <ShareActions
              text={policyShareText(p)}
              whatsappHref={whatsappLink(policyShareText(p), (p.customers as { mobile_number?: string | null } | null)?.mobile_number)}
              pdfHref={customer ? `/customers/${customer.id}/export` : undefined}
              pdfExtras={pdfExtras(statementPolicies, valueEntries)}
            />
            <LinkCustomerDialog policyId={p.id} holderName={p.policyholder_name} linked={!!customer} />
            <Button variant="outline" asChild>
              <Link href={`/policies/${p.id}/edit`}>
                <Pencil /> Correct
              </Link>
            </Button>
          </>
        }
      />

      {marked && (
        <Card className="mb-4 flex items-start gap-3 border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <Flag className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
          <span className="flex-1">
            <strong className="text-base">{marked.label}</strong>
            {p.manual_status_at && <span className="text-red-700"> · marked {formatDateTime(p.manual_status_at)}</span>}
            <span className="block text-red-700">
              {p.manual_status_note ? `“${p.manual_status_note}”` : marked.detail}. Not shown in dues or reminders.
            </span>
          </span>
        </Card>
      )}

      {pendingReq?.status === "APPLIED" && pendingReq.to_fup === p.first_unpaid_premium && (
        <Card className="mb-4 flex flex-col gap-3 border-blue-200 bg-blue-50 p-4 text-sm text-blue-900 sm:flex-row sm:items-center">
          <BellRing className="h-5 w-5 shrink-0 text-blue-600" />
          <span className="flex-1">
            The customer marked this premium paid on the portal on {formatDateTime(pendingReq.created_at)}
            {pendingReq.payment_date ? ` (payment date ${formatDate(pendingReq.payment_date)})` : ""}
            {pendingReq.note ? ` — “${pendingReq.note}”` : ""}. F.U.P. moved {formatMonth(pendingReq.from_fup)} →{" "}
            <strong>{formatMonth(pendingReq.to_fup)}</strong>. If LIC has not received it, move it back.
          </span>
          <RevertFupButton policyId={p.id} fup={p.first_unpaid_premium} label="Move back" size="sm" />
        </Card>
      )}

      {pendingReq?.status === "PENDING" && (
        <Card className="mb-4 flex flex-col gap-3 border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 sm:flex-row sm:items-center">
          <BellRing className="h-5 w-5 shrink-0 text-amber-600" />
          <span className="flex-1">
            The customer reported this premium as paid on {formatDateTime(pendingReq.created_at)}
            {pendingReq.payment_date ? ` (payment date ${formatDate(pendingReq.payment_date)})` : ""}
            {pendingReq.note ? ` — “${pendingReq.note}”` : ""}. Approve to move F.U.P. {formatMonth(pendingReq.from_fup)} →{" "}
            <strong>{formatMonth(pendingReq.to_fup)}</strong>.
          </span>
          <FupRequestActions requestId={pendingReq.id} label={`${p.policy_number}: ${formatMonth(pendingReq.to_fup)}`} />
        </Card>
      )}

      {!customer && (
        <Card className="mb-4 flex items-start gap-3 border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          This policy is not linked to a customer profile, so it is not visible in the customer portal.
        </Card>
      )}

      {/* Summary strip */}
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="relative overflow-hidden rounded-xl p-4 text-white shadow-[0_10px_24px_-14px_rgb(0_0_0/0.45)] bg-gradient-to-br from-blue-500 to-blue-600">
          <ShieldCheck aria-hidden className="absolute -right-3 -top-3 h-20 w-20 opacity-15" />
          <p className="relative text-xs font-medium text-white/85">Sum assured</p>
          <p className="tabular relative mt-1.5 text-xl font-semibold tracking-[-0.02em] sm:text-2xl">{formatINR(p.sum_assured, true)}</p>
          <p className="relative mt-0.5 truncate text-xs text-white/80">{planName(p) ?? `Plan ${p.plan_term_premium_term ?? "—"}`}</p>
        </div>
        <div className="relative overflow-hidden rounded-xl p-4 text-white shadow-[0_10px_24px_-14px_rgb(0_0_0/0.45)] bg-gradient-to-br from-emerald-500 to-teal-600">
          <ReceiptIndianRupee aria-hidden className="absolute -right-3 -top-3 h-20 w-20 opacity-15" />
          <p className="relative text-xs font-medium text-white/85">Premium</p>
          <p className="tabular relative mt-1.5 text-xl font-semibold tracking-[-0.02em] sm:text-2xl">{formatINR(p.premium_amount)}</p>
          <p className="relative mt-0.5 text-xs text-white/80">{p.payment_mode ?? "Mode not set"}</p>
        </div>
        {marked ? (
          <div className="relative overflow-hidden rounded-xl p-4 text-white shadow-[0_10px_24px_-14px_rgb(0_0_0/0.45)] bg-gradient-to-br from-red-500 to-rose-600">
            <Flag aria-hidden className="absolute -right-3 -top-3 h-20 w-20 opacity-15" />
            <p className="relative text-xs font-medium text-white/85">Policy marked</p>
            <p className="relative mt-1.5 text-xl font-semibold tracking-[-0.02em] sm:text-2xl">{marked.label}</p>
            <p className="relative mt-0.5 text-xs text-white/80">No premium due</p>
          </div>
        ) : fullyPaid ? (
          <div className="relative overflow-hidden rounded-xl p-4 text-white shadow-[0_10px_24px_-14px_rgb(0_0_0/0.45)] bg-gradient-to-br from-emerald-500 to-teal-600">
            <ShieldCheck aria-hidden className="absolute -right-3 -top-3 h-20 w-20 opacity-15" />
            <p className="relative text-xs font-medium text-white/85">Premiums</p>
            <p className="relative mt-1.5 text-xl font-semibold tracking-[-0.02em] sm:text-2xl">All paid</p>
            <p className="relative mt-0.5 text-xs text-white/80">Last F.U.P. {formatMonth(p.first_unpaid_premium)} · no premium due</p>
          </div>
        ) : matured ? (
          <div className="relative overflow-hidden rounded-xl p-4 text-white shadow-[0_10px_24px_-14px_rgb(0_0_0/0.45)] bg-gradient-to-br from-teal-500 to-emerald-600">
            <PartyPopper aria-hidden className="absolute -right-3 -top-3 h-20 w-20 opacity-15" />
            <p className="relative text-xs font-medium text-white/85">Matured on</p>
            <p className="tabular relative mt-1.5 text-xl font-semibold tracking-[-0.02em] sm:text-2xl">{formatDate(p.maturity_date)}</p>
            <p className="relative mt-0.5 text-xs text-white/80">No premium due</p>
          </div>
        ) : (
          <div className="relative overflow-hidden rounded-xl p-4 text-white shadow-[0_10px_24px_-14px_rgb(0_0_0/0.45)] bg-gradient-to-br from-amber-500 to-orange-500">
            <CalendarClock aria-hidden className="absolute -right-3 -top-3 h-20 w-20 opacity-15" />
            <p className="relative text-xs font-medium text-white/85">Next due</p>
            <p className="tabular relative mt-1.5 text-xl font-semibold tracking-[-0.02em] sm:text-2xl">{nextDue ? formatDate(nextDue) : "—"}</p>
            <p className="relative mt-0.5 text-xs text-white/80">F.U.P. {formatMonth(p.first_unpaid_premium)}</p>
          </div>
        )}
        <div className="relative overflow-hidden rounded-xl border border-neutral-200 bg-white p-4">
          <span aria-hidden className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-rose-500 via-amber-500 to-emerald-500" />
          <p className="text-xs font-medium text-slate-500">Policy status</p>
          <div className="mt-1.5">
            <PolicyStatusBadge policy={p} />
          </div>
          <p className="mt-1.5 text-xs text-slate-500">Maturity {formatDate(p.maturity_date)}</p>
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-600 ring-1 ring-blue-100">
                <ScrollText className="h-4 w-4" />
              </span>
              Policy details
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <section className="rounded-xl bg-blue-50/60 p-4 ring-1 ring-blue-100">
              <p className="mb-3 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-blue-700">
                <UserRound className="h-3.5 w-3.5" /> Customer
              </p>
              <dl className="grid grid-cols-2 gap-x-6 gap-y-4 md:grid-cols-3">
                <Field label="Policy number">
                  <span className="inline-flex items-center gap-1">
                    <span className="tabular">{p.policy_number}</span>
                    <CopyButton value={p.policy_number} label="Copy policy number" />
                  </span>
                </Field>
                <Field label="Policyholder">{p.policyholder_name}</Field>
                <Field label="Customer">
                  {customer ? (
                    <Link href={`/customers/${customer.id}`} className="text-primary hover:underline">
                      {customer.full_name}
                    </Link>
                  ) : (
                    "Not linked"
                  )}
                </Field>
                <Field label="Date of birth">{formatDate(customer?.date_of_birth)}</Field>
                <Field label="Mobile">{customer?.mobile_number ?? "—"}</Field>
                <Field label="Address" className="col-span-2 md:col-span-1">
                  {customer?.address ?? "—"}
                </Field>
              </dl>
            </section>

            <section className="rounded-xl bg-teal-50/60 p-4 ring-1 ring-teal-100">
              <p className="mb-3 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-teal-700">
                <FileText className="h-3.5 w-3.5" /> Plan
              </p>
              <dl className="grid grid-cols-2 gap-x-6 gap-y-4 md:grid-cols-3">
                <Field label="Plan / Term / PPT">{p.plan_term_premium_term ?? "—"}</Field>
                {planName(p) && <Field label="Plan name">{planName(p)}</Field>}
                <Field label="Agency code">{p.agency_code}</Field>
                <Field label="Date of commencement">{formatDate(p.date_of_commencement)}</Field>
                <Field label="Maturity date">{formatDate(p.maturity_date)}</Field>
                <Field label="Sum assured">{formatINR(p.sum_assured, true)}</Field>
                <Field label="Premium">{formatINR(p.premium_amount)}</Field>
                <Field label="Mode">{p.payment_mode ?? "—"}</Field>
                <Field label="Source">
                  <Badge variant="neutral">{p.source.replace(/_/g, " ").toLowerCase()}</Badge>
                </Field>
              </dl>
            </section>

            <section className="rounded-xl bg-emerald-50/60 p-4 ring-1 ring-emerald-100">
              <p className="mb-3 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-emerald-700">
                <ShieldCheck className="h-3.5 w-3.5" /> Status
              </p>
              <dl className="grid grid-cols-2 gap-x-6 gap-y-4 md:grid-cols-3">
                <Field label={marked ? "Policy status (marked by you)" : "Policy status (LIC rules)"} className="col-span-2">
                  <PolicyStatusBadge policy={p} detail />
                </Field>
                {p.policy_status && (
                  <Field label="Status in LIC record">
                    <Badge variant="neutral">{p.policy_status}</Badge>
                  </Field>
                )}
                <Field label="Last updated">{formatDateTime(p.updated_at)}</Field>
              </dl>
            </section>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-600 ring-1 ring-amber-100">
                <CalendarClock className="h-4 w-4" />
              </span>
              Premium due
            </CardTitle>
            <CardDescription>
              {marked ? `Marked ${marked.label.toLowerCase()}` : matured ? "This policy has matured" : fullyPaid ? "Premium paying term complete" : "Based on stored F.U.P. and latest LIC due list"}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {marked ? (
              <div className="rounded-xl bg-red-50 p-4 ring-1 ring-red-200">
                <p className="flex items-center gap-2 font-semibold text-red-800">
                  <Flag className="h-5 w-5" /> {marked.label}
                </p>
                <p className="mt-1 text-sm text-red-700">
                  No premium is due.{p.first_unpaid_premium ? ` Last F.U.P. on record: ${formatMonth(p.first_unpaid_premium)}.` : ""}
                </p>
              </div>
            ) : fullyPaid ? (
              <div className="rounded-xl bg-emerald-50 p-4 ring-1 ring-emerald-200">
                <p className="flex items-center gap-2 font-semibold text-emerald-800">
                  <ShieldCheck className="h-5 w-5" /> All premiums paid
                </p>
                <p className="mt-1 text-sm text-emerald-700">
                  The premium paying term is complete (F.U.P. {formatMonth(p.first_unpaid_premium)}). No premium is due; the policy stays in force
                  {p.maturity_date ? ` till maturity on ${formatDate(p.maturity_date)}` : ""}.
                </p>
              </div>
            ) : matured ? (
              <div className="rounded-xl bg-teal-50 p-4 ring-1 ring-teal-200">
                <p className="flex items-center gap-2 font-semibold text-teal-800">
                  <PartyPopper className="h-5 w-5" /> Matured on {formatDate(p.maturity_date)}
                </p>
                <p className="mt-1 text-sm text-teal-700">No premium is due any more. Maturity benefit is payable as per the policy terms.</p>
              </div>
            ) : (
              <>
                <dl className="grid gap-4">
                  <Field label="F.U.P.">
                    {p.policy_status === "No premium due" && !p.first_unpaid_premium ? (
                      <Badge variant="success">No premium due</Badge>
                    ) : (
                      <FupBadge fup={p.first_unpaid_premium} />
                    )}
                    {p.first_unpaid_premium_source && (
                      <span className="ml-2 text-xs text-muted-foreground">source: {p.first_unpaid_premium_source}</span>
                    )}
                  </Field>
                  <Field label="Next due date (F.U.P. month, D.O.C. day)">{formatDate(nextDue)}</Field>
                  <Field label="Latest due list">
                    {p.due_list_month ? (
                      <>
                        {formatMonth(p.due_list_month)} · {p.due_list_installments ?? "—"} installment(s) ·{" "}
                        {formatINR(p.due_list_total_premium)}
                        {p.due_list_flag && (
                          <Badge variant="info" className="ml-2">
                            {FLAG_LABEL[p.due_list_flag] ?? p.due_list_flag}
                          </Badge>
                        )}
                      </>
                    ) : (
                      "Not in any imported due list"
                    )}
                  </Field>
                </dl>
                <PremiumCalendar
                  className="mt-5 border-t pt-4"
                  fup={p.first_unpaid_premium}
                  mode={p.payment_mode}
                  doc={p.date_of_commencement}
                  ppt={p.premium_paying_term}
                  noPremiumDue={p.policy_status === "No premium due"}
                />
              </>
            )}
          </CardContent>
        </Card>
      </div>
      <Card className="mt-4">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-rose-50 text-rose-600 ring-1 ring-rose-100">
              <Gift className="h-4 w-4" />
            </span>
            Benefits & nominee
          </CardTitle>
          {p.details_synced_at && <CardDescription>From the agent app (LIC data), updated {formatDateTime(p.details_synced_at)}</CardDescription>}
        </CardHeader>
        <CardContent>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-4 md:grid-cols-4">
            <Field label="Maturity amount (approx.)">{maturityNow ? formatINR(maturityNow.amount, true) : "—"}</Field>
            <Field label="Maturity date">{formatDate(p.maturity_date)}</Field>
            {p.age100_benefit !== null && <Field label="On age 100">{formatINR(p.age100_benefit, true)}</Field>}
            <Field label="Last premium due">{formatDate(p.last_premium_date)}</Field>
            <Field label="Nominee">
              {p.nominee_name ?? "—"}
              {(p.nominee_relation || p.nominee_age) && (
                <span className="block text-xs font-normal text-muted-foreground">
                  {[p.nominee_relation, p.nominee_age ? `${p.nominee_age} yrs` : null].filter(Boolean).join(" · ")}
                </span>
              )}
            </Field>
          </dl>

          {sb.length > 0 && (
            <div className="mt-5 rounded-xl border bg-slate-50/60 p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="font-semibold text-slate-900">Survival benefits ({sb.length} installments)</p>
                <p className="text-sm text-muted-foreground">
                  Total {formatINR(sbTotal, true)} · {sbReceived.length} received ({formatINR(sbReceived.reduce((a, s) => a + Number(s.amount), 0), true)})
                </p>
              </div>
              {nextSb && (
                <p className="mt-2 text-sm">
                  Next: <strong>{formatINR(nextSb.amount, true)}</strong> on <strong>{formatDate(nextSb.due_date)}</strong> (installment {nextSb.installment_no})
                </p>
              )}
              <div className="mt-3 flex flex-wrap gap-1.5">
                {sb.slice(0, 60).map((s) => (
                  <span
                    key={s.installment_no}
                    title={`Installment ${s.installment_no}: ${formatINR(s.amount, true)}${s.due_date < today ? " · received" : ""}`}
                    className={cn(
                      "tabular rounded-md px-2 py-1 text-xs ring-1",
                      s.due_date < today ? "bg-emerald-50 text-emerald-700 ring-emerald-200" : s === nextSb ? "bg-blue-600 text-white ring-blue-600" : "bg-white text-slate-600 ring-slate-200",
                    )}
                  >
                    {s.due_date < today ? "✓ " : ""}
                    {formatDate(s.due_date)} · {formatINR(s.amount, true)}
                  </span>
                ))}
                {sb.length > 60 && <span className="px-2 py-1 text-xs text-muted-foreground">+{sb.length - 60} more</span>}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <HeightWeightCard
        policyId={p.id}
        height={p.height_cm === null || p.height_cm === undefined ? null : Number(p.height_cm)}
        weight={p.weight_kg === null || p.weight_kg === undefined ? null : Number(p.weight_kg)}
      />

      <PolicyValuesCard
        policyId={p.id}
        entries={ownEntries}
        shown={{ MATURITY: !!p.show_maturity, BONUS: !!p.show_bonus, SURRENDER: !!p.show_surrender, LOAN: !!p.show_loan }}
        importedMaturity={p.maturity_amount === null ? null : Number(p.maturity_amount)}
        loanClosedOn={p.loan_closed_on ?? null}
      />

      <Card className="mt-4">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg ring-1 bg-pink-50 text-pink-600 ring-pink-100">
              <History className="h-4 w-4" />
            </span>
            Update history
          </CardTitle>
          <CardDescription>Every change with its source and reason</CardDescription>
        </CardHeader>
        <CardContent className="px-0 md:px-0">
          {history?.length ? (
            <Table>
              <THead>
                <TR>
                  <TH>When</TH>
                  <TH>Field</TH>
                  <TH>Old</TH>
                  <TH>New</TH>
                  <TH>Reason / source</TH>
                </TR>
              </THead>
              <TBody>
                {history.map((h) => (
                  <TR key={h.id}>
                    <TD className="whitespace-nowrap text-muted-foreground">{formatDateTime(h.updated_at)}</TD>
                    <TD className="whitespace-nowrap font-medium">{FIELD_LABEL[h.field_name] ?? h.field_name}</TD>
                    <TD className="tabular text-muted-foreground">{displayFieldValue(h.field_name, h.previous_value)}</TD>
                    <TD className="tabular">{displayFieldValue(h.field_name, h.new_value)}</TD>
                    <TD className="min-w-[220px] text-muted-foreground">
                      {h.source_import_id ? (
                        <Link href={`/imports/${h.source_import_id}`} className="text-primary hover:underline">
                          {h.update_reason}
                        </Link>
                      ) : (
                        h.update_reason
                      )}
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          ) : (
            <EmptyState icon={History} title="No changes recorded yet" className="border-t" />
          )}
        </CardContent>
      </Card>

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg ring-1 bg-orange-50 text-orange-600 ring-orange-100">
              <FileText className="h-4 w-4" />
            </span>
            Premium due lists
            </CardTitle>
          </CardHeader>
          <CardContent className="px-0 md:px-0">
            {dues?.length ? (
              <Table>
                <THead>
                  <TR>
                    <TH>Month</TH>
                    <TH>F.U.P.</TH>
                    <TH>Flag</TH>
                    <TH className="text-right">Due</TH>
                  </TR>
                </THead>
                <TBody>
                  {dues.map((d) => (
                    <TR key={d.id}>
                      <TD>
                        <Link href={`/imports/${d.import_batch_id}`} className="tabular hover:underline">
                          {formatMonth(d.due_month)}
                        </Link>
                      </TD>
                      <TD className="tabular">{formatMonth(d.fup)}</TD>
                      <TD>{d.flag ? FLAG_LABEL[d.flag] ?? d.flag : "—"}</TD>
                      <TD className="tabular text-right">
                        {d.installments_due} × {formatINR(d.installment_premium)} = {formatINR(d.total_premium)}
                      </TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            ) : (
              <EmptyState icon={FileText} title="Not in any imported due list" className="border-t" />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg ring-1 bg-emerald-50 text-emerald-600 ring-emerald-100">
              <ReceiptIndianRupee className="h-4 w-4" />
            </span>
            Commission entries
            </CardTitle>
            <CardDescription>Commission for a DueDt means that premium is paid; F.U.P. moves to the next installment.</CardDescription>
          </CardHeader>
          <CardContent className="px-0 md:px-0">
            {commissions?.length ? (
              <Table>
                <THead>
                  <TR>
                    <TH>DueDt</TH>
                    <TH>Adj.Date</TH>
                    <TH>Bill</TH>
                    <TH className="text-right">Premium</TH>
                    <TH className="text-right">Commn.</TH>
                  </TR>
                </THead>
                <TBody>
                  {commissions.map((c) => (
                    <TR key={c.id}>
                      <TD className="tabular">{formatDate(c.due_date)}</TD>
                      <TD className="tabular">{formatDate(c.adjustment_date)}</TD>
                      <TD className="whitespace-nowrap">
                        <Link href={`/imports/${c.import_batch_id}`} className="hover:underline">
                          {formatMonth(c.reporting_period)} ({c.batch_label})
                        </Link>
                      </TD>
                      <TD className="tabular text-right">{formatINR(c.premium)}</TD>
                      <TD className="tabular text-right">{formatINR(c.commission)}</TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            ) : (
              <EmptyState icon={ReceiptIndianRupee} title="No commission recorded" className="border-t" />
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
