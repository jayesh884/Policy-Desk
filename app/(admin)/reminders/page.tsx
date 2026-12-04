import { todayIst } from "@/lib/utils/policy-status";
import Link from "next/link";
import { ArrowLeft, BellRing, CheckCircle2, MessageSquareText, PhoneOff, Repeat2, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { requireAdmin } from "@/lib/auth/admin";
import { Card } from "@/components/ui/primitives";
import { EmptyState, PageHeader, Pagination } from "@/components/ui/misc";
import { FilterBar } from "@/components/filter-bar";
import { RemindersList, type ReminderRow } from "@/components/reminders/reminders-list";
import { MessageKitProvider, MessageLangPicker } from "@/components/messages/message-kit";
import { loadMessageKit } from "@/lib/messages/server";
import { addMonths, currentMonthIso, formatDate, formatMonth } from "@/lib/utils/format";
import { dueDateFromFup, PAYMENT_MODES } from "@/lib/utils/normalize";
import { buildHref, pageParam, sanitizeSearch } from "@/lib/utils/search";
import { cn } from "@/lib/utils/cn";

export const metadata = { title: "Reminders" };
const PAGE_SIZE = 50;

const RANGES: Record<string, { label: string; from: number; to: number }> = {
  due: { label: "Due now (this month + 2 mo. overdue)", from: -2, to: 0 },
  this: { label: "This month only", from: 0, to: 0 },
  next: { label: "Next month", from: 1, to: 1 },
  overdue: { label: "Overdue (last 6 months)", from: -6, to: -1 },
};

const STATUSES: Record<string, string> = {
  pending: "Not sent in this round",
  sent: "Done in this round",
  nomobile: "Mobile number missing",
};
const MAX_ROUND = 5;
const ordinal = (n: number) => `${n}${["th", "st", "nd", "rd"][n % 10 > 3 || (n % 100 >= 11 && n % 100 <= 13) ? 0 : n % 10]}`;

export default async function RemindersPage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string; status?: string; mode?: string; from?: string; to?: string; round?: string; q?: string; page?: string }>;
}) {
  const sp = await searchParams;
  const { supabase } = await requireAdmin();
  const month = currentMonthIso();
  const rangeKey = RANGES[sp.range ?? ""] ? sp.range! : "due";
  const range = RANGES[rangeKey];
  const page = pageParam(sp.page);
  const q = sanitizeSearch(sp.q);
  const modes = (sp.mode ?? "").split(",").filter((m) => (PAYMENT_MODES as string[]).includes(m));
  // Due-date range (dd/mm picked in the filter bar). One side alone means that single day.
  const isDate = (v?: string) => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v);
  const dateFrom = isDate(sp.from) ? sp.from! : isDate(sp.to) ? sp.to! : null;
  const dateTo = isDate(sp.to) ? sp.to! : dateFrom;
  const byDate = !!dateFrom && !!dateTo && dateFrom <= dateTo;
  // Reminder round: in round N a policy is "done" once it has N sends for its current F.U.P.
  const round = Math.min(MAX_ROUND, Math.max(1, Number.parseInt(sp.round ?? "1", 10) || 1));

  let query = supabase
    .from("policies")
    .select(
      "id, policy_number, agency_code, policyholder_name, plan_term_premium_term, sum_assured, premium_amount, payment_mode, premium_paying_term, date_of_commencement, maturity_date, first_unpaid_premium, policy_status, manual_status, due_list_month, due_list_installments, due_list_total_premium, customers(id, full_name, date_of_birth, mobile_number, email, address, is_active)",
    )
    .gte("first_unpaid_premium", byDate ? `${dateFrom!.slice(0, 7)}-01` : addMonths(month, range.from))
    .lte("first_unpaid_premium", byDate ? `${dateTo!.slice(0, 7)}-01` : addMonths(month, range.to))
    // Matured policies have no premium left to remind about.
    .or(`maturity_date.is.null,maturity_date.gt.${todayIst()}`)
    .is("manual_status", null)
    // Fully paid (premium paying term over): nothing left to remind about.
    .eq("premiums_complete", false)
    .order("first_unpaid_premium", { ascending: true })
    .order("date_of_commencement", { ascending: true })
    .limit(2000);
  if (modes.length) query = query.in("payment_mode", modes);
  if (q) query = /^\d+$/.test(q) ? query.ilike("policy_number", `%${q}%`) : query.ilike("policyholder_name", `%${q}%`);
  const { data: policies, error } = await query;

  // Which of these policies already got a reminder for their current F.U.P.
  const ids = (policies ?? []).map((p) => p.id);
  const sent = new Map<string, { at: string; count: number; log: string[] }>();
  for (let i = 0; i < ids.length; i += 300) {
    const { data } = await supabase
      .from("premium_reminders")
      .select("policy_id, fup, sent_at, sent_count, sent_log")
      .in("policy_id", ids.slice(i, i + 300));
    for (const r of data ?? []) sent.set(`${r.policy_id}|${r.fup}`, { at: r.sent_at, count: r.sent_count, log: r.sent_log ?? [] });
  }

  const inRange = (p: { first_unpaid_premium: string | null; date_of_commencement: string | null }) => {
    if (!byDate) return true;
    const due = dueDateFromFup(p.first_unpaid_premium, p.date_of_commencement);
    return !!due && due >= dateFrom! && due <= dateTo!;
  };
  const all: ReminderRow[] = (policies ?? []).filter(inRange).map((p) => {
    const c = p.customers as unknown as ReminderRow["customer"];
    const s = sent.get(`${p.id}|${p.first_unpaid_premium}`);
    return {
      id: p.id,
      policy_number: p.policy_number,
      agency_code: p.agency_code,
      policyholder_name: p.policyholder_name,
      plan_term_premium_term: p.plan_term_premium_term,
      sum_assured: p.sum_assured,
      premium_amount: p.premium_amount,
      payment_mode: p.payment_mode,
      premium_paying_term: p.premium_paying_term,
      date_of_commencement: p.date_of_commencement,
      maturity_date: p.maturity_date,
      first_unpaid_premium: p.first_unpaid_premium,
      policy_status: p.policy_status,
      due_list_month: p.due_list_month,
      due_list_installments: p.due_list_installments,
      due_list_total_premium: p.due_list_total_premium,
      customer: c,
      sent_at: s?.at ?? null,
      sent_count: s?.count ?? 0,
      sent_log: s?.log ?? [],
    };
  });

  // Earliest due date first (F.U.P. month + D.O.C. day), then name.
  const dueOf = (r: ReminderRow) => dueDateFromFup(r.first_unpaid_premium, r.date_of_commencement) ?? "";
  all.sort((a, b) => dueOf(a).localeCompare(dueOf(b)) || a.policyholder_name.localeCompare(b.policyholder_name));

  const hasMobile = (r: ReminderRow) => !!r.customer?.mobile_number;
  const stats = {
    total: all.length,
    sent: all.filter((r) => r.sent_count >= round).length,
    pending: all.filter((r) => r.sent_count < round && hasMobile(r)).length,
    noMobile: all.filter((r) => !hasMobile(r)).length,
  };
  const filtered =
    sp.status === "sent"
      ? all.filter((r) => r.sent_count >= round)
      : sp.status === "pending"
        ? all.filter((r) => r.sent_count < round)
        : sp.status === "nomobile"
          ? all.filter((r) => !hasMobile(r))
          : all;
  const rows = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const tiles = [
    { label: "Due in list", value: stats.total, icon: BellRing, cls: "text-indigo-600 bg-indigo-50" },
    { label: `${ordinal(round)} pending`, value: stats.pending, icon: Send, cls: "text-rose-600 bg-rose-50" },
    { label: `${ordinal(round)} done`, value: stats.sent, icon: CheckCircle2, cls: "text-emerald-600 bg-emerald-50" },
    { label: "Mobile missing", value: stats.noMobile, icon: PhoneOff, cls: "text-amber-600 bg-amber-50" },
  ];

  const { templates, images } = await loadMessageKit(supabase);

  return (
    <MessageKitProvider kit={{ templates, images }}>
      <PageHeader
        title="Premium reminders"
        description={`WhatsApp reminders for premiums due · current month ${formatMonth(month)}`}
        actions={
          <>
            <MessageLangPicker />
            <Button variant="outline" asChild>
              <Link href="/messages">
                <MessageSquareText /> Edit messages
              </Link>
            </Button>
            {round > 1 && (
              <Button variant="outline" asChild>
                <Link href={buildHref("/reminders", { ...sp, round: round - 1 === 1 ? undefined : round - 1, page: undefined })}>
                  <ArrowLeft /> Back to {ordinal(round - 1)}
                </Link>
              </Button>
            )}
            {round < MAX_ROUND && (
              <Button asChild>
                <Link href={buildHref("/reminders", { ...sp, round: round + 1, status: undefined, page: undefined })}>
                  <Repeat2 /> Send {ordinal(round + 1)} reminder
                </Link>
              </Button>
            )}
          </>
        }
      />

      <div
        className={cn(
          "mb-4 flex flex-col gap-0.5 rounded-2xl border px-4 py-2.5 text-sm sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-3",
          round === 1 ? "border-indigo-100 bg-indigo-50/60 text-indigo-900" : "border-violet-200 bg-violet-50 text-violet-900",
        )}
      >
        <span className="inline-flex shrink-0 items-center gap-2 font-semibold">
          <Repeat2 className="h-4 w-4" /> Round: {ordinal(round)} reminder
        </span>
        <span className="text-xs opacity-80">
          {round === 1
            ? "Sent rows are marked done. Tap “Send 2nd reminder” to remind them again. Counts restart when F.U.P. moves."
            : `WhatsApp shows again for anyone with fewer than ${round} reminders for the current F.U.P.`}
        </span>
      </div>

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {tiles.map((t) => (
          <Card key={t.label} className="flex items-center gap-3 p-3 sm:p-3.5">
            <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl", t.cls)}>
              <t.icon className="h-5 w-5" />
            </span>
            <span className="min-w-0">
              <span className="tabular block text-xl font-semibold leading-tight text-slate-900">{t.value}</span>
              <span className="block text-xs leading-tight text-slate-500">{t.label}</span>
            </span>
          </Card>
        ))}
      </div>

      <Card className="overflow-hidden">
        <FilterBar
          placeholder="Search policy number or name"
          filters={[
            {
              name: "range",
              wide: true,
              label: RANGES.due.label,
              options: Object.entries(RANGES)
                .filter(([k]) => k !== "due")
                .map(([value, r]) => ({ value, label: r.label })),
            },
            { name: "status", label: "All statuses", options: Object.entries(STATUSES).map(([value, label]) => ({ value, label })) },
            { name: "mode", label: "All modes", multi: true, options: PAYMENT_MODES.map((m) => ({ value: m, label: m })) },
          ]}
          dateRange={{ from: "from", to: "to", label: "Due date (F.U.P.)" }}
        />
        {byDate && (
          <p className="border-t bg-indigo-50/50 px-4 py-2 text-xs text-indigo-800 md:px-5">
            Showing premiums due from <strong>{formatDate(dateFrom)}</strong> to <strong>{formatDate(dateTo)}</strong> (due date = F.U.P. month with the D.O.C. day). The period dropdown is ignored while dates are set.
          </p>
        )}
        {error ? (
          <p className="p-6 text-sm text-destructive">{error.message}</p>
        ) : rows.length ? (
          <>
            <RemindersList rows={rows} currentMonth={month} round={round} />
            <Pagination page={page} pageSize={PAGE_SIZE} total={filtered.length} makeHref={(p) => buildHref("/reminders", { ...sp, page: p })} />
          </>
        ) : (
          <EmptyState icon={BellRing} title="No premiums to remind" description="Nothing matches the selected period and filters." className="border-t" />
        )}
      </Card>
    </MessageKitProvider>
  );
}
