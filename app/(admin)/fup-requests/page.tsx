import Link from "next/link";
import { ArrowRight, BellRing } from "lucide-react";
import { requireAdmin } from "@/lib/auth/admin";
import { Badge, Card } from "@/components/ui/primitives";
import { EmptyState, PageHeader } from "@/components/ui/misc";
import { cn } from "@/lib/utils/cn";
import { FupRequestActions } from "@/components/policies/fup-request-actions";
import { RevertFupButton } from "@/components/policies/revert-fup-button";
import { formatDate, formatDateTime, formatINR, formatMonth } from "@/lib/utils/format";

export const metadata = { title: "Customer Updates" };

const STATUS = {
  APPLIED: { label: "Marked paid by customer", variant: "info" as const },
  REVERTED: { label: "Moved back by you", variant: "neutral" as const },
  PENDING: { label: "Waiting for you", variant: "warning" as const },
  APPROVED: { label: "Approved", variant: "success" as const },
  REJECTED: { label: "Rejected", variant: "neutral" as const },
};

export default async function FupRequestsPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const sp = await searchParams;
  const { supabase } = await requireAdmin();
  const status = sp.status && ["REVERTED", "PENDING", "ALL"].includes(sp.status) ? sp.status : "APPLIED";

  let q = supabase
    .from("fup_update_requests")
    .select(
      "id, status, from_fup, to_fup, payment_date, note, decision_note, created_at, decided_at, policies(id, policy_number, payment_mode, premium_amount, first_unpaid_premium), customers(id, full_name, mobile_number)",
    )
    .order("created_at", { ascending: false })
    .limit(200);
  if (status !== "ALL") q = q.eq("status", status);
  const [{ data }, { count: pendingCount }] = await Promise.all([
    q,
    supabase.from("fup_update_requests").select("id", { count: "exact", head: true }).eq("status", "PENDING"),
  ]);

  const tabs: [string, string][] = [
    ["APPLIED", "Marked paid by customers"],
    ["REVERTED", "Moved back"],
    ...(pendingCount ? ([["PENDING", `Older reports (${pendingCount})`]] as [string, string][]) : []),
    ["ALL", "All"],
  ];

  return (
    <>
      <PageHeader
        title="Customer updates"
        description="Premiums customers marked as paid on the portal. Their F.U.P. has already moved; if LIC has not received the payment, move it back."
      />
      <Card className="overflow-hidden">
        <nav className="flex gap-1 overflow-x-auto px-2 py-2" aria-label="Filter by status">
          {tabs.map(([key, label]) => (
            <Link
              key={key}
              href={key === "APPLIED" ? "/fup-requests" : `/fup-requests?status=${key}`}
              className={cn(
                "shrink-0 rounded-lg px-3 py-1.5 text-sm font-medium",
                status === key ? "bg-indigo-50 text-indigo-700" : "text-slate-500 hover:bg-slate-100",
              )}
            >
              {label}
            </Link>
          ))}
        </nav>
        {data?.length ? (
          <ul className="divide-y border-t">
            {data.map((r) => {
              const pol = r.policies as unknown as {
                id: string;
                policy_number: string;
                payment_mode: string | null;
                premium_amount: number | null;
                first_unpaid_premium: string | null;
              } | null;
              const cus = r.customers as unknown as { id: string; full_name: string; mobile_number: string | null } | null;
              const st = STATUS[r.status as keyof typeof STATUS];
              const canRevert = r.status === "APPLIED" && pol?.first_unpaid_premium === r.to_fup;
              return (
                <li key={r.id} className="flex flex-col gap-3 px-4 py-4 md:flex-row md:items-center md:px-5">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link href={`/customers/${cus?.id}`} className="font-semibold text-slate-900 hover:underline">
                        {cus?.full_name}
                      </Link>
                      <Badge variant={st.variant}>{st.label}</Badge>
                      {r.status === "APPLIED" && !canRevert && <Badge variant="neutral">F.U.P. changed since</Badge>}
                    </div>
                    <p className="mt-0.5 text-sm text-slate-600">
                      <Link href={`/policies/${pol?.id}`} className="tabular font-medium text-indigo-600 hover:underline">
                        {pol?.policy_number}
                      </Link>{" "}
                      · {pol?.payment_mode ?? "—"} {formatINR(pol?.premium_amount)} · F.U.P.{" "}
                      <span className="font-semibold">{formatMonth(r.from_fup)}</span> <ArrowRight className="inline h-3.5 w-3.5" />{" "}
                      <span className="font-semibold text-emerald-700">{formatMonth(r.to_fup)}</span>
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {r.status === "PENDING" ? "Reported" : "Marked"} {formatDateTime(r.created_at)}
                      {r.payment_date ? ` · paid on ${formatDate(r.payment_date)}` : ""}
                      {r.note ? ` · “${r.note}”` : ""}
                      {cus?.mobile_number ? ` · ${cus.mobile_number}` : ""}
                      {r.decision_note ? ` · your note: ${r.decision_note}` : ""}
                    </p>
                  </div>
                  {r.status === "PENDING" && <FupRequestActions requestId={r.id} label={`${pol?.policy_number}: ${formatMonth(r.to_fup)}`} />}
                  {canRevert && pol && <RevertFupButton policyId={pol.id} fup={pol.first_unpaid_premium} label="Move back" size="sm" />}
                </li>
              );
            })}
          </ul>
        ) : (
          <EmptyState
            icon={BellRing}
            title="Nothing here"
            description="When a customer marks a premium paid on the portal, it appears here and on your dashboard."
            className="border-t"
          />
        )}
      </Card>
    </>
  );
}
