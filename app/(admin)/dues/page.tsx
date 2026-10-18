import { todayIst } from "@/lib/utils/policy-status";
import Link from "next/link";
import { CalendarClock } from "lucide-react";
import { requireAdmin } from "@/lib/auth/admin";
import { Badge, Card } from "@/components/ui/primitives";
import { EmptyState, PageHeader, Pagination } from "@/components/ui/misc";
import { FilterBar } from "@/components/filter-bar";
import { FupBadge } from "@/components/policies/fup-badge";
import { addMonths, currentMonthIso, formatDate, formatINR, formatMonth } from "@/lib/utils/format";
import { dueDateFromFup, PAYMENT_MODES } from "@/lib/utils/normalize";
import { buildHref, pageParam, sanitizeSearch } from "@/lib/utils/search";
import { cn } from "@/lib/utils/cn";
import { FLAG_LABEL } from "@/lib/constants";

export const metadata = { title: "Upcoming Dues" };
const PAGE_SIZE = 50;

const RANGES: Record<string, { label: string; from?: number; to?: number }> = {
  overdue: { label: "Overdue", to: -1 },
  this: { label: "This month", from: 0, to: 0 },
  next: { label: "Next month", from: 1, to: 1 },
  "3m": { label: "This + next 2 months", from: 0, to: 2 },
  all: { label: "Overdue + next 3 months", to: 3 },
};

export default async function DuesPage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string; mode?: string; q?: string; page?: string }>;
}) {
  const sp = await searchParams;
  const { supabase } = await requireAdmin();
  const month = currentMonthIso();
  const rangeKey = RANGES[sp.range ?? ""] ? sp.range! : "3m";
  const range = RANGES[rangeKey];
  const page = pageParam(sp.page);
  const q = sanitizeSearch(sp.q);

  let query = supabase
    .from("policies")
    .select(
      "id, policy_number, policyholder_name, first_unpaid_premium, date_of_commencement, payment_mode, premium_amount, due_list_month, due_list_installments, due_list_total_premium, due_list_flag, customers(mobile_number)",
      { count: "exact" },
    )
    .not("first_unpaid_premium", "is", null)
    .or(`maturity_date.is.null,maturity_date.gt.${todayIst()}`)
    .is("manual_status", null)
    .order("first_unpaid_premium", { ascending: true })
    .order("date_of_commencement", { ascending: true })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (range.from !== undefined) query = query.gte("first_unpaid_premium", addMonths(month, range.from));
  if (range.to !== undefined) query = query.lte("first_unpaid_premium", addMonths(month, range.to));
  const modes = (sp.mode ?? "").split(",").filter((m) => (PAYMENT_MODES as string[]).includes(m));
  if (modes.length) query = query.in("payment_mode", modes);
  if (q) query = /^\d+$/.test(q) ? query.ilike("policy_number", `%${q}%`) : query.ilike("policyholder_name", `%${q}%`);

  const { data, count, error } = await query;

  return (
    <>
      <PageHeader
        title="Upcoming premium dues"
        description="Based on each policy's stored F.U.P. Due date = F.U.P. month with the D.O.C. day."
      />
      <Card className="overflow-hidden">
        <FilterBar
          placeholder="Search policy number or name"
          filters={[
            {
              name: "range",
              wide: true,
              label: RANGES["3m"].label,
              options: Object.entries(RANGES)
                .filter(([k]) => k !== "3m")
                .map(([value, r]) => ({ value, label: r.label })),
            },
            { name: "mode", label: "All modes", multi: true, options: PAYMENT_MODES.map((m) => ({ value: m, label: m })) },
          ]}
        />
        {error ? (
          <p className="p-6 text-sm text-destructive">{error.message}</p>
        ) : data?.length ? (
          <>
            <ul className="divide-y border-t">
              {data.map((p) => {
                const due = dueDateFromFup(p.first_unpaid_premium, p.date_of_commencement);
                const overdue = p.first_unpaid_premium! < month;
                const mobile = (p.customers as unknown as { mobile_number: string | null } | null)?.mobile_number;
                const fromDueList = p.due_list_month && p.due_list_month >= addMonths(month, -1);
                return (
                  <li key={p.id}>
                    <Link
                      href={`/policies/${p.id}`}
                      className={cn("flex flex-col gap-2 px-4 py-3 hover:bg-muted/40 sm:flex-row sm:items-center md:px-5", overdue && "bg-red-50/30")}
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium">{p.policyholder_name}</p>
                        <p className="tabular text-xs text-muted-foreground">
                          {p.policy_number} · {p.payment_mode ?? "—"} · {formatINR(p.premium_amount)}
                          {mobile ? ` · ${mobile}` : ""}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        {fromDueList && p.due_list_installments && p.due_list_installments > 1 && (
                          <Badge variant="danger">
                            {p.due_list_installments} dues · {formatINR(p.due_list_total_premium)}
                          </Badge>
                        )}
                        {p.due_list_flag && <Badge variant="info">{FLAG_LABEL[p.due_list_flag] ?? p.due_list_flag}</Badge>}
                        <span className="tabular text-muted-foreground">Due {formatDate(due)}</span>
                        <FupBadge fup={p.first_unpaid_premium} />
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
            <Pagination page={page} pageSize={PAGE_SIZE} total={count ?? 0} makeHref={(p) => buildHref("/dues", { ...sp, page: p })} />
          </>
        ) : (
          <EmptyState
            icon={CalendarClock}
            title="No dues in this range"
            description={`Nothing with F.U.P. in the selected period (current month ${formatMonth(month)}).`}
            className="border-t"
          />
        )}
      </Card>
    </>
  );
}
