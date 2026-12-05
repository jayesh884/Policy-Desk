import { todayIst } from "@/lib/utils/policy-status";
import Link from "next/link";
import { AlertTriangle, CalendarClock, CalendarDays, CalendarRange, ChevronRight, IndianRupee, Phone, type LucideIcon } from "lucide-react";
import { requireAdmin } from "@/lib/auth/admin";
import { Badge, Card } from "@/components/ui/primitives";
import { EmptyState, PageHeader, Pagination } from "@/components/ui/misc";
import { FilterBar } from "@/components/filter-bar";
import { addMonths, currentMonthIso, formatDate, formatINR, formatMonth } from "@/lib/utils/format";
import { dueDateFromFup, PAYMENT_MODES } from "@/lib/utils/normalize";
import { buildHref, pageParam, sanitizeSearch } from "@/lib/utils/search";
import { cn } from "@/lib/utils/cn";
import { FLAG_LABEL } from "@/lib/constants";
import { BulkFupButton, DuesPageTick, DuesSelectionBar, DuesTick } from "@/components/dues/dues-selection";

export const metadata = { title: "Upcoming Dues" };
const PAGE_SIZE = 50;

const RANGES: Record<string, { label: string; from?: number; to?: number }> = {
  overdue: { label: "Overdue", to: -1 },
  this: { label: "This month", from: 0, to: 0 },
  next: { label: "Next month", from: 1, to: 1 },
  "3m": { label: "This + next 2 months", from: 0, to: 2 },
  all: { label: "Overdue + next 3 months", to: 3 },
};

const COLS =
  "id, policy_number, policyholder_name, first_unpaid_premium, date_of_commencement, payment_mode, premium_amount, due_list_month, due_list_installments, due_list_total_premium, due_list_flag, customers(mobile_number)";

/* Urgency colours (blue / teal / amber / rose stay coloured in the mono theme). */
type Urgency = "overdue" | "this" | "next" | "later";
const URGENCY: Record<Urgency, { bar: string; chip: string; avatar: string; label: string }> = {
  overdue: { bar: "bg-rose-500", chip: "bg-rose-50 text-rose-700 ring-rose-200", avatar: "from-rose-500 to-pink-600", label: "Overdue" },
  this: { bar: "bg-amber-500", chip: "bg-amber-50 text-amber-800 ring-amber-200", avatar: "from-amber-500 to-orange-500", label: "This month" },
  next: { bar: "bg-blue-500", chip: "bg-blue-50 text-blue-700 ring-blue-200", avatar: "from-blue-500 to-blue-600", label: "Next month" },
  later: { bar: "bg-teal-500", chip: "bg-teal-50 text-teal-700 ring-teal-200", avatar: "from-teal-500 to-emerald-600", label: "Later" },
};
const MODE_TONE: Record<string, string> = {
  Monthly: "bg-pink-50 text-pink-700 ring-pink-200",
  SSS: "bg-pink-50 text-pink-700 ring-pink-200",
  Quarterly: "bg-blue-50 text-blue-700 ring-blue-200",
  "Half-Yearly": "bg-orange-50 text-orange-700 ring-orange-200",
  Yearly: "bg-emerald-50 text-emerald-700 ring-emerald-200",
};

const initials = (n: string) =>
  n
    .split(/[\s/]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();

function Tile({ icon: Icon, label, value, hint, tone, href, active }: { icon: LucideIcon; label: string; value: string; hint: string; tone: string; href: string; active: boolean }) {
  return (
    <Link
      href={href}
      className={cn(
        "group relative block overflow-hidden rounded-xl bg-gradient-to-br p-4 text-white shadow-[0_10px_24px_-14px_rgb(0_0_0/0.45)] transition-transform duration-150 hover:-translate-y-0.5",
        tone,
        active && "ring-2 ring-neutral-950 ring-offset-2",
      )}
    >
      <Icon aria-hidden className="absolute -right-3 -top-3 h-20 w-20 opacity-15 transition-transform duration-200 group-hover:scale-110" />
      <p className="relative flex items-center gap-1.5 text-xs font-medium text-white/85">
        <Icon className="h-3.5 w-3.5" /> {label}
      </p>
      <p className="tabular relative mt-2 text-2xl font-semibold tracking-[-0.03em]">{value}</p>
      <p className="relative mt-0.5 truncate text-xs text-white/80">{hint}</p>
    </Link>
  );
}

export default async function DuesPage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string; mode?: string; q?: string; page?: string; from?: string; to?: string; month?: string }>;
}) {
  const sp = await searchParams;
  const { supabase } = await requireAdmin();
  const month = currentMonthIso();
  const today = todayIst();
  const rangeKey = RANGES[sp.range ?? ""] ? sp.range! : "3m";
  const range = RANGES[rangeKey];
  const page = pageParam(sp.page);
  const q = sanitizeSearch(sp.q);
  const modes = (sp.mode ?? "").split(",").filter((m) => (PAYMENT_MODES as string[]).includes(m));
  // Due-date range from the filter bar. One side alone means that single day.
  const isDate = (v?: string) => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v);
  const dateFrom = isDate(sp.from) ? sp.from! : isDate(sp.to) ? sp.to! : null;
  const dateTo = isDate(sp.to) ? sp.to! : dateFrom;
  const byDate = !!dateFrom && !!dateTo && dateFrom <= dateTo;
  // One F.U.P. month (from a dashboard bar): same rule as the chart, so the counts match.
  const fupMonth = !byDate && /^\d{4}-(0[1-9]|1[0-2])$/.test(sp.month ?? "") ? `${sp.month}-01` : null;

  // Same base filter for the list and the tile counts: live policies with a F.U.P.
  const base = (cols: string, opts?: { count: "exact"; head?: boolean }) => {
    let b = supabase
      .from("policies")
      .select(cols, opts)
      .not("first_unpaid_premium", "is", null)
      .or(`maturity_date.is.null,maturity_date.gt.${today}`)
      .is("manual_status", null)
      .eq("premiums_complete", false);
    if (modes.length) b = b.in("payment_mode", modes);
    if (q) b = /^\d+$/.test(q) ? b.ilike("policy_number", `%${q}%`) : b.ilike("policyholder_name", `%${q}%`);
    return b;
  };

  let query = base(COLS, { count: "exact" }).order("first_unpaid_premium", { ascending: true }).order("date_of_commencement", { ascending: true });
  if (byDate) {
    // The due date is computed (F.U.P. month + D.O.C. day): load the months, then keep exact dates below.
    query = query.gte("first_unpaid_premium", `${dateFrom!.slice(0, 7)}-01`).lte("first_unpaid_premium", `${dateTo!.slice(0, 7)}-01`).limit(5000);
  } else if (fupMonth) {
    query = query.eq("first_unpaid_premium", fupMonth).range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  } else {
    if (range.from !== undefined) query = query.gte("first_unpaid_premium", addMonths(month, range.from));
    if (range.to !== undefined) query = query.lte("first_unpaid_premium", addMonths(month, range.to));
    query = query.range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  }

  const [{ data: raw, count: rawCount, error }, overdueC, thisC, nextC] = await Promise.all([
    query,
    base("id", { count: "exact", head: true }).lt("first_unpaid_premium", month),
    base("id", { count: "exact", head: true }).eq("first_unpaid_premium", month),
    base("id", { count: "exact", head: true }).eq("first_unpaid_premium", addMonths(month, 1)),
  ]);

  type Row = {
    id: string;
    policy_number: string;
    policyholder_name: string;
    first_unpaid_premium: string;
    date_of_commencement: string | null;
    payment_mode: string | null;
    premium_amount: number | null;
    due_list_month: string | null;
    due_list_installments: number | null;
    due_list_total_premium: number | null;
    due_list_flag: string | null;
    customers: { mobile_number: string | null } | null;
  };
  let rows = (raw ?? []) as unknown as Row[];
  let total = rawCount ?? 0;
  if (byDate) {
    rows = rows.filter((p) => {
      const due = dueDateFromFup(p.first_unpaid_premium, p.date_of_commencement);
      return !!due && due >= dateFrom! && due <= dateTo!;
    });
    total = rows.length;
  }
  const totalPremium = rows.reduce((a, p) => a + Number(p.premium_amount ?? 0), 0);
  const shown = byDate ? rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE) : rows;

  const urgencyOf = (fup: string): Urgency => (fup < month ? "overdue" : fup === month ? "this" : fup === addMonths(month, 1) ? "next" : "later");
  const tileHref = (r: string) => buildHref("/dues", { q: sp.q, mode: sp.mode, range: r });
  const clearMonthHref = buildHref("/dues", { ...sp, month: undefined, page: undefined });

  return (
    <>
      <PageHeader
        title="Upcoming premium dues"
        description="Based on each policy's stored F.U.P. Due date = F.U.P. month with the D.O.C. day."
      />

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile icon={AlertTriangle} label="Overdue" value={String(overdueC.count ?? 0)} hint="F.U.P. before this month" tone="from-rose-500 to-pink-600" href={tileHref("overdue")} active={!byDate && !fupMonth && rangeKey === "overdue"} />
        <Tile icon={CalendarClock} label="This month" value={String(thisC.count ?? 0)} hint={formatMonth(month)} tone="from-amber-500 to-orange-500" href={tileHref("this")} active={!byDate && !fupMonth && rangeKey === "this"} />
        <Tile icon={CalendarDays} label="Next month" value={String(nextC.count ?? 0)} hint={formatMonth(addMonths(month, 1))} tone="from-blue-500 to-blue-600" href={tileHref("next")} active={!byDate && !fupMonth && rangeKey === "next"} />
        <Tile
          icon={IndianRupee}
          label={byDate ? "Premium in dates" : fupMonth ? `Premium · F.U.P. ${formatMonth(fupMonth)}` : "Premium on this page"}
          value={formatINR(totalPremium, true)}
          hint={`${total.toLocaleString("en-IN")} ${total === 1 ? "policy" : "policies"} in view`}
          tone="from-emerald-500 to-teal-600"
          href={buildHref("/dues", { ...sp, page: undefined })}
          active={false}
        />
      </div>

      <Card className="overflow-hidden">
        <div className="h-1.5 bg-gradient-to-r from-rose-500 via-amber-500 to-blue-500" />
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
          dateRange={{ from: "from", to: "to", label: "Due date" }}
          actions={<BulkFupButton className="ml-auto" />}
        />
        {byDate && (
          <p className="flex items-center gap-2 border-t border-blue-100 bg-blue-50 px-4 py-2 text-xs text-blue-800 md:px-5">
            <CalendarRange className="h-4 w-4 shrink-0" />
            <span>
              Showing premiums due from <strong>{formatDate(dateFrom)}</strong> to <strong>{formatDate(dateTo)}</strong>. The period dropdown is ignored while dates
              are set.
            </span>
          </p>
        )}
        {fupMonth && (
          <p className="flex flex-wrap items-center gap-2 border-t border-blue-100 bg-blue-50 px-4 py-2 text-xs text-blue-800 md:px-5">
            <CalendarRange className="h-4 w-4 shrink-0" />
            <span className="flex-1">
              Showing <strong>{total.toLocaleString("en-IN")}</strong> {total === 1 ? "policy" : "policies"} with F.U.P. <strong>{formatMonth(fupMonth)}</strong> (from the
              dashboard chart). The period dropdown is ignored.
            </span>
            <Link href={clearMonthHref} className="font-semibold underline underline-offset-2">
              Show all dues
            </Link>
          </p>
        )}
        {error ? (
          <p className="p-6 text-sm text-destructive">{error.message}</p>
        ) : shown.length ? (
          <>
            <DuesPageTick ids={shown.map((p) => p.id)} />
            <ul className="divide-y border-t">
              {shown.map((p) => {
                const due = dueDateFromFup(p.first_unpaid_premium, p.date_of_commencement);
                const u = URGENCY[urgencyOf(p.first_unpaid_premium)];
                const mobile = p.customers?.mobile_number;
                const fromDueList = p.due_list_month && p.due_list_month >= addMonths(month, -1);
                return (
                  <li key={p.id} className={cn("relative flex items-stretch", urgencyOf(p.first_unpaid_premium) === "overdue" && "bg-rose-50/40")}>
                    <span aria-hidden className={cn("pointer-events-none absolute inset-y-2 left-0 w-1 rounded-r-full", u.bar)} />
                    {/* Tick sits outside the row link: a near miss never opens the policy. */}
                    <DuesTick id={p.id} label={p.policyholder_name} />
                    <Link
                      href={`/policies/${p.id}`}
                      className="flex min-w-0 flex-1 flex-col gap-2 py-3 pl-1 pr-4 hover:bg-muted/40 sm:flex-row sm:items-center md:pr-5"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-3">
                        <span className={cn("hidden h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br text-xs font-semibold text-white sm:flex", u.avatar)}>
                          {initials(p.policyholder_name)}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate font-medium">{p.policyholder_name}</p>
                          <p className="tabular flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-muted-foreground">
                            <span>{p.policy_number}</span>
                            {p.payment_mode && (
                              <span className={cn("rounded px-1.5 py-px text-[11px] font-medium ring-1", MODE_TONE[p.payment_mode] ?? "bg-neutral-100 text-neutral-600 ring-neutral-200")}>
                                {p.payment_mode}
                              </span>
                            )}
                            <span className="font-medium text-neutral-800">{formatINR(p.premium_amount)}</span>
                            {mobile && (
                              <span className="inline-flex items-center gap-0.5">
                                <Phone className="h-3 w-3" /> {mobile}
                              </span>
                            )}
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-xs sm:justify-end">
                        {fromDueList && p.due_list_installments && p.due_list_installments > 1 && (
                          <Badge variant="danger">
                            {p.due_list_installments} dues · {formatINR(p.due_list_total_premium)}
                          </Badge>
                        )}
                        {p.due_list_flag && <Badge variant="info">{FLAG_LABEL[p.due_list_flag] ?? p.due_list_flag}</Badge>}
                        <span className={cn("tabular inline-flex items-center gap-1.5 rounded-md px-2 py-1 font-medium ring-1", u.chip)}>
                          <CalendarClock className="h-3.5 w-3.5" />
                          {formatDate(due)}
                          <span className="font-normal opacity-75">· {u.label}</span>
                        </span>
                        <ChevronRight className="hidden h-4 w-4 text-muted-foreground sm:block" />
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
            <Pagination page={page} pageSize={PAGE_SIZE} total={total} makeHref={(p) => buildHref("/dues", { ...sp, page: p })} />
            <DuesSelectionBar />
          </>
        ) : (
          <EmptyState
            icon={CalendarClock}
            title="No dues in this range"
            description={byDate ? `Nothing due between ${formatDate(dateFrom)} and ${formatDate(dateTo)}.` : `Nothing with F.U.P. in the selected period (current month ${formatMonth(month)}).`}
            className="border-t"
          />
        )}
      </Card>
    </>
  );
}
