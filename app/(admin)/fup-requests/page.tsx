import Link from "next/link";
import { ArrowRight, BellRing } from "lucide-react";
import { requireAdmin } from "@/lib/auth/admin";
import { Badge, Card } from "@/components/ui/primitives";
import { EmptyState, PageHeader } from "@/components/ui/misc";
import { cn } from "@/lib/utils/cn";
import { FupRequestActions } from "@/components/policies/fup-request-actions";
import { formatDate, formatDateTime, formatINR, formatMonth } from "@/lib/utils/format";

export const metadata = { title: "Customer Updates" };

const STATUS = {
  PENDING: { label: "Waiting for you", variant: "warning" as const },
  APPROVED: { label: "Approved", variant: "success" as const },
  REJECTED: { label: "Rejected", variant: "neutral" as const },
};

export default async function FupRequestsPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const sp = await searchParams;
  const { supabase } = await requireAdmin();
  const status = sp.status && ["APPROVED", "REJECTED", "ALL"].includes(sp.status) ? sp.status : "PENDING";

  let q = supabase
    .from("fup_update_requests")
    .select(
      "id, status, from_fup, to_fup, payment_date, note, decision_note, created_at, decided_at, policies(id, policy_number, payment_mode, premium_amount), customers(id, full_name, mobile_number)",
    )
    .order("created_at", { ascending: false })
    .limit(200);
  if (status !== "ALL") q = q.eq("status", status);
  const { data } = await q;

  return (
    <>
      <PageHeader
        title="Customer updates"
        description="Premium payments reported by customers on the portal. Approve to update F.U.P., or reject with a reason."
      />
      <Card className="overflow-hidden">
        <nav className="flex gap-1 overflow-x-auto px-2 py-2" aria-label="Filter by status">
          {[
            ["PENDING", "Waiting for you"],
            ["APPROVED", "Approved"],
            ["REJECTED", "Rejected"],
            ["ALL", "All"],
          ].map(([key, label]) => (
            <Link
              key={key}
              href={key === "PENDING" ? "/fup-requests" : `/fup-requests?status=${key}`}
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
              const pol = r.policies as unknown as { id: string; policy_number: string; payment_mode: string | null; premium_amount: number | null } | null;
              const cus = r.customers as unknown as { id: string; full_name: string; mobile_number: string | null } | null;
              const st = STATUS[r.status as keyof typeof STATUS];
              return (
                <li key={r.id} className="flex flex-col gap-3 px-4 py-4 md:flex-row md:items-center md:px-5">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link href={`/customers/${cus?.id}`} className="font-semibold text-slate-900 hover:underline">
                        {cus?.full_name}
                      </Link>
                      <Badge variant={st.variant}>{st.label}</Badge>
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
                      Reported {formatDateTime(r.created_at)}
                      {r.payment_date ? ` · paid on ${formatDate(r.payment_date)}` : ""}
                      {r.note ? ` · “${r.note}”` : ""}
                      {cus?.mobile_number ? ` · ${cus.mobile_number}` : ""}
                      {r.decision_note ? ` · reason: ${r.decision_note}` : ""}
                    </p>
                  </div>
                  {r.status === "PENDING" && <FupRequestActions requestId={r.id} label={`${pol?.policy_number}: ${formatMonth(r.to_fup)}`} />}
                </li>
              );
            })}
          </ul>
        ) : (
          <EmptyState
            icon={BellRing}
            title={status === "PENDING" ? "No payment reports waiting" : "Nothing here"}
            description="When a customer reports a paid premium on the portal, it appears here for you to confirm."
            className="border-t"
          />
        )}
      </Card>
    </>
  );
}
