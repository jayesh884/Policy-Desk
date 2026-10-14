"use client";

import { useState } from "react";
import { AlertTriangle, CalendarClock, ScrollText } from "lucide-react";
import { Badge, Card, CardContent, CardHeader, CardTitle } from "@/components/ui/primitives";
import { EmptyState, Field } from "@/components/ui/misc";
import { cn } from "@/lib/utils/cn";
import { currentMonthIso, formatDate, formatINR, formatMonth } from "@/lib/utils/format";
import { FLAG_LABEL } from "@/lib/constants";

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
}

export function PolicyViewer({ policies }: { policies: PortalPolicy[] }) {
  const [active, setActive] = useState(0);
  if (!policies.length) {
    return (
      <Card>
        <EmptyState icon={ScrollText} title="No policies linked yet" description="Please contact your agent." />
      </Card>
    );
  }
  const p = policies[Math.min(active, policies.length - 1)];
  const month = currentMonthIso();
  const overdue = p.first_unpaid_premium !== null && p.first_unpaid_premium < month;
  const thisMonth = p.first_unpaid_premium === month;
  const recentDueList = p.due_list_month && p.due_list_month >= month.slice(0, 4) + "-01-01";

  return (
    <div className="space-y-4">
      {policies.length > 1 && (
        <div className="-mx-4 overflow-x-auto px-4">
          <div className="flex gap-2" role="tablist" aria-label="Your policies">
            {policies.map((x, i) => (
              <button
                key={x.key}
                role="tab"
                aria-selected={i === active}
                onClick={() => setActive(i)}
                className={cn(
                  "shrink-0 rounded-lg border px-3 py-2 text-left text-sm transition-colors",
                  i === active ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:border-primary/40",
                )}
              >
                <span className="tabular block font-medium">{x.policy_number}</span>
                <span className={cn("block text-xs", i === active ? "text-primary-foreground/80" : "text-muted-foreground")}>
                  {x.policyholder_name}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      <Card className={cn(overdue ? "border-red-200" : thisMonth ? "border-amber-200" : "")}>
        <CardContent className="flex items-center gap-4 pt-4 md:pt-5">
          <div
            className={cn(
              "flex h-12 w-12 shrink-0 items-center justify-center rounded-full",
              overdue ? "bg-red-50 text-red-700" : thisMonth ? "bg-amber-50 text-amber-700" : "bg-accent text-primary",
            )}
          >
            {overdue ? <AlertTriangle className="h-6 w-6" /> : <CalendarClock className="h-6 w-6" />}
          </div>
          <div className="min-w-0">
            <p className="text-sm text-muted-foreground">Next premium due (F.U.P.)</p>
            {p.no_premium_due && !p.first_unpaid_premium ? (
              <>
                <p className="text-2xl font-semibold text-emerald-700">No premium due</p>
                <p className="text-sm text-muted-foreground">No further premium is payable on this policy.</p>
              </>
            ) : (
              <>
                <p className="tabular text-2xl font-semibold">{formatMonth(p.first_unpaid_premium)}</p>
                <p className="text-sm text-muted-foreground">
                  {p.next_due_date ? `Due date ${formatDate(p.next_due_date)}` : "Due date not available"} ·{" "}
                  {formatINR(p.premium_amount)} {p.payment_mode ? `(${p.payment_mode})` : ""}
                </p>
              </>
            )}
            {overdue && <p className="mt-1 text-sm font-medium text-red-700">This premium is overdue. Please contact your agent.</p>}
          </div>
        </CardContent>
      </Card>

      {recentDueList && p.due_list_installments ? (
        <Card>
          <CardContent className="pt-4 text-sm md:pt-5">
            As per LIC&apos;s due list for {formatMonth(p.due_list_month)}: {p.due_list_installments} installment
            {p.due_list_installments > 1 ? "s" : ""} due, total {formatINR(p.due_list_total_premium)}.
            {p.due_list_flag && (
              <Badge variant="info" className="ml-2">
                {FLAG_LABEL[p.due_list_flag] ?? p.due_list_flag}
              </Badge>
            )}
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Policy details</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-4 sm:grid-cols-3">
            <Field label="Policy number">
              <span className="tabular">{p.policy_number}</span>
            </Field>
            <Field label="Policyholder">{p.policyholder_name}</Field>
            <Field label="Plan / Term">
              {p.plan_term_premium_term ?? "—"}
              {p.policy_term ? <span className="block text-xs text-muted-foreground">Plan {p.plan_number}, {p.policy_term} years</span> : null}
            </Field>
            <Field label="Premium paying term">{p.premium_paying_term ? `${p.premium_paying_term} years` : "—"}</Field>
            <Field label="Sum assured">{formatINR(p.sum_assured, true)}</Field>
            <Field label="Premium">{formatINR(p.premium_amount)}</Field>
            <Field label="Payment mode">{p.payment_mode ?? "—"}</Field>
            <Field label="Date of commencement">{formatDate(p.date_of_commencement)}</Field>
            <Field label="Maturity date">{formatDate(p.maturity_date)}</Field>
            <Field label="F.U.P.">{formatMonth(p.first_unpaid_premium)}</Field>
          </dl>
          <p className="mt-5 text-xs text-muted-foreground">
            Details are maintained by your agent from LIC records and may take a few days to reflect recent payments. For maturity,
            bonus or surrender values, please contact your agent or LIC.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
