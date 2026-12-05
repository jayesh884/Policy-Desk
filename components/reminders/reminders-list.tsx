"use client";
import { isQueued, runOrQueue, toastQueued } from "@/lib/offline/outbox";

import { useSafeTransition } from "@/lib/hooks/use-safe-transition";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarClock, CheckCircle2, ExternalLink, Loader2, MessageCircle, Pencil, Phone, PhoneOff, UserRound } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge, Input, Label, Textarea } from "@/components/ui/primitives";
import { Field } from "@/components/ui/misc";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { CopyButton } from "@/components/copy-button";
import { DatePicker } from "@/components/ui/date-picker";
import { FupBadge } from "@/components/policies/fup-badge";
import { PremiumCalendar } from "@/components/policies/premium-calendar";
import { PolicyStatusBadge } from "@/components/policies/policy-status-badge";
import { planName } from "@/lib/lic-plans";
import { UpdateFupButton } from "@/components/policies/update-fup-button";
import { cn } from "@/lib/utils/cn";
import { formatDate, formatDateTime, formatINR, formatMonth } from "@/lib/utils/format";
import { dueDateFromFup } from "@/lib/utils/normalize";
import { premiumMessage } from "@/lib/messages/templates";
import { useMessageKit, useMessageLang, useSendMessage } from "@/components/messages/message-kit";

import { markReminderSentAction, undoLastReminderAction } from "@/app/(admin)/reminders/actions";

export interface ReminderRow {
  id: string;
  policy_number: string;
  agency_code: string;
  policyholder_name: string;
  plan_term_premium_term: string | null;
  sum_assured: number | null;
  premium_amount: number | null;
  payment_mode: string | null;
  premium_paying_term: number | null;
  date_of_commencement: string | null;
  maturity_date: string | null;
  first_unpaid_premium: string | null;
  policy_status: string | null;
  due_list_month: string | null;
  due_list_installments: number | null;
  due_list_total_premium: number | null;
  customer: {
    id: string;
    full_name: string;
    date_of_birth: string | null;
    mobile_number: string | null;
    email: string | null;
    address: string | null;
    is_active: boolean;
  } | null;
  sent_at: string | null;
  sent_count: number;
  sent_log: string[];
}

const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
const ordinal = (n: number) => `${n}${["th", "st", "nd", "rd"][n % 10 > 3 || (n % 100 >= 11 && n % 100 <= 13) ? 0 : n % 10]}`;
const shortDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short" });

/** Chips like "1st ✓ 14 Oct · 2nd ✓ 20 Oct" for every reminder sent for the current F.U.P. */
function SendChips({ log }: { log: string[] }) {
  if (!log.length) return null;
  return (
    <>
      {log.map((at, i) => (
        <Badge key={at + i} variant="success" title={`${ordinal(i + 1)} reminder sent ${formatDateTime(at)}`}>
          <CheckCircle2 className="h-3 w-3" /> {ordinal(i + 1)} · {shortDate(at)}
        </Badge>
      ))}
    </>
  );
}

export function RemindersList({ rows, currentMonth, round }: { rows: ReminderRow[]; currentMonth: string; round: number }) {
  const router = useRouter();
  // Sends made on this page, so the row flips to "done" immediately after a click.
  // `base` is the server count when the first local send happened; once a refresh brings
  // the server count up, the local entries stop being added on top (no double counting).
  const [sentNow, setSentNow] = useState<Record<string, { base: number; times: string[] }>>({});
  const localOf = (r: ReminderRow) => {
    const s = sentNow[r.id];
    if (!s) return [];
    const extra = Math.max(0, s.base + s.times.length - r.sent_count);
    return s.times.slice(s.times.length - extra);
  };
  const logOf = (r: ReminderRow) => [...r.sent_log, ...localOf(r)];
  const countOf = (r: ReminderRow) => r.sent_count + localOf(r).length;
  const isDone = (r: ReminderRow) => countOf(r) >= round;
  const [detailsId, setDetailsId] = useState<string | null>(null);
  const [editId, setEditId] = useState<string | null>(null);
  const details = rows.find((r) => r.id === detailsId) ?? null;
  const editing = rows.find((r) => r.id === editId) ?? null;

  const kit = useMessageKit();
  const lang = useMessageLang();
  const send = useSendMessage();
  const messageFor = (r: ReminderRow, nth: number) => premiumMessage(kit.templates, lang, r, currentMonth, nth);

  const sendReminder = async (r: ReminderRow) => {
    const mobile = r.customer?.mobile_number;
    if (!mobile) {
      toast.error("Mobile number missing — add it first");
      if (r.customer) setEditId(r.id);
      return;
    }
    if (isDone(r)) return;
    const nth = countOf(r) + 1;
    if (!(await send((l) => premiumMessage(kit.templates, l, r, currentMonth, nth), mobile, r.policyholder_name))) return;
    if (!r.first_unpaid_premium) return;
    setSentNow((s) => {
      const local = localOf(r);
      return { ...s, [r.id]: { base: r.sent_count, times: [...local, new Date().toISOString()] } };
    });
    markReminderSentAction(r.id, r.first_unpaid_premium).then((res) => {
      if (!res.ok) toast.error(`Could not save "sent" status: ${res.error}`);
      else router.refresh(); // update the counters at the top
    });
  };

  // Number corrected (old one was wrong / not on WhatsApp): the send to the old number for this
  // round no longer counts, so "Send on WhatsApp" is enabled again for every policy of that customer.
  const reopenAfterNumberChange = async (customerId: string) => {
    const affected = rows.filter((r) => r.customer?.id === customerId && r.first_unpaid_premium && countOf(r) > 0 && isDone(r));
    if (!affected.length) return;
    setSentNow((s) => {
      const next = { ...s };
      for (const r of affected) delete next[r.id];
      return next;
    });
    const res = await undoLastReminderAction(affected.map((r) => ({ policyId: r.id, fup: r.first_unpaid_premium! })));
    if (!res.ok) {
      toast.error(`Could not reopen the reminder: ${res.error}`);
      return;
    }
    toast.success("Mobile changed — the reminder to the old number is undone. Send it again on WhatsApp.");
    router.refresh();
  };

  return (
    <>
      <ul className="divide-y border-t">
        {rows.map((r) => {
          const log = logOf(r);
          const done = isDone(r);
          const overdue = !!r.first_unpaid_premium && r.first_unpaid_premium < currentMonth;
          const due = dueDateFromFup(r.first_unpaid_premium, r.date_of_commencement);
          const mobile = r.customer?.mobile_number;
          return (
            <li
              key={r.id}
              className={cn(
                "relative transition-colors hover:bg-slate-50/80",
                done ? "bg-emerald-50/25" : overdue && "bg-rose-50/30",
              )}
            >
              {/* status stripe */}
              <span
                aria-hidden
                className={cn("absolute inset-y-0 left-0 w-1", done ? "bg-emerald-400" : overdue ? "bg-rose-400" : "bg-amber-400")}
              />
              <div className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center md:px-5">
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => setDetailsId(r.id)}
                  onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), setDetailsId(r.id))}
                  className="flex min-w-0 flex-1 cursor-pointer items-start gap-3 rounded-md text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
                  data-row-open
                >
                  <span
                    aria-hidden
                    className={cn(
                      "mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[13px] font-semibold",
                      done ? "bg-emerald-100 text-emerald-700" : overdue ? "bg-rose-100 text-rose-700" : "bg-indigo-100 text-indigo-700",
                    )}
                  >
                    {done ? <CheckCircle2 className="h-5 w-5" /> : initialsOf(r.policyholder_name)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="line-clamp-2 min-w-0 break-words font-semibold leading-snug text-slate-900">{r.policyholder_name}</p>
                      <span className="shrink-0 sm:hidden">
                        <FupBadge fup={r.first_unpaid_premium} maturity={r.maturity_date} />
                      </span>
                    </div>
                    <p className="tabular mt-0.5 flex flex-wrap items-center gap-x-1 text-xs text-slate-500">
                      <span className="inline-flex items-center font-medium text-slate-600">
                        {r.policy_number}
                        <CopyButton value={r.policy_number} label="Copy policy number" className="h-6 w-6" />
                      </span>
                      <span>
                        {r.payment_mode ?? "—"} · <span className="font-semibold text-slate-700">{formatINR(r.premium_amount)}</span>
                      </span>
                    </p>
                    <p className="tabular mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                      <span className={cn("inline-flex items-center gap-1", overdue && "font-medium text-rose-600")}>
                        <CalendarClock className="h-3.5 w-3.5" /> Due {formatDate(due)}
                        {overdue ? " · overdue" : ""}
                      </span>
                      {mobile ? (
                        <span className="inline-flex items-center gap-1">
                          <Phone className="h-3.5 w-3.5" /> {mobile}
                        </span>
                      ) : (
                        <Badge variant="warning" className="px-2 py-0">
                          <PhoneOff className="h-3 w-3" /> No mobile
                        </Badge>
                      )}
                    </p>
                    {log.length > 0 && (
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        <SendChips log={log} />
                      </div>
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-[auto_1fr] gap-2 pl-[52px] sm:flex sm:shrink-0 sm:items-center sm:pl-0">
                  <span className="hidden sm:inline-flex">
                    <FupBadge fup={r.first_unpaid_premium} maturity={r.maturity_date} />
                  </span>
                  <Button
                    variant="outline"
                    onClick={() => setEditId(r.id)}
                    aria-label="Edit customer details"
                    className="h-10 px-3 sm:h-8 sm:px-2.5 sm:text-xs"
                  >
                    <Pencil /> Edit
                  </Button>
                  {done ? (
                    <span
                      className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-emerald-50 px-3 text-sm font-semibold text-emerald-700 ring-1 ring-emerald-200 sm:h-8 sm:min-w-[118px] sm:text-xs"
                      title={log.length ? `Last sent ${formatDateTime(log[log.length - 1])}` : undefined}
                    >
                      <CheckCircle2 className="h-4 w-4" /> {ordinal(round)} reminder done
                    </span>
                  ) : (
                    <Button
                      onClick={() => sendReminder(r)}
                      className="h-10 bg-emerald-600 text-white hover:bg-emerald-700 sm:h-8 sm:min-w-[118px] sm:text-xs"
                    >
                      <MessageCircle /> {log.length ? `Send ${ordinal(log.length + 1)} reminder` : "Send on WhatsApp"}
                    </Button>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ul>

      <DetailsDialog
        row={details}
        currentMonth={currentMonth}
        log={details ? logOf(details) : []}
        done={details ? isDone(details) : false}
        round={round}
        onClose={() => setDetailsId(null)}
        onSend={sendReminder}
        messageFor={messageFor}
        onEdit={(r) => {
          setDetailsId(null);
          setEditId(r.id);
        }}
      />
      <EditCustomerDialog row={editing} onClose={() => setEditId(null)} onMobileChanged={reopenAfterNumberChange} />
    </>
  );
}

function DetailsDialog({
  row: r,
  currentMonth,
  log,
  done,
  round,
  onClose,
  onSend,
  onEdit,
  messageFor,
}: {
  row: ReminderRow | null;
  currentMonth: string;
  log: string[];
  done: boolean;
  round: number;
  onClose: () => void;
  onSend: (r: ReminderRow) => void;
  onEdit: (r: ReminderRow) => void;
  messageFor: (r: ReminderRow, nth: number) => { text: string };
}) {
  const c = r?.customer;
  return (
    <Dialog open={!!r} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-2xl">
        {r && (
          <>
            <DialogHeader>
              <DialogTitle>{c?.full_name ?? r.policyholder_name}</DialogTitle>
              <DialogDescription>
                {log.length
                  ? log.map((at, i) => `${ordinal(i + 1)} reminder ${formatDateTime(at)}`).join(" · ")
                  : "No reminder sent for this F.U.P. yet"}
              </DialogDescription>
            </DialogHeader>

            <section className="rounded-xl border bg-slate-50/60 p-4">
              <p className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-900">
                <UserRound className="h-4 w-4 text-indigo-500" /> Customer details
              </p>
              {c ? (
                <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
                  <Field label="Name">{c.full_name}</Field>
                  <Field label="Date of birth">{formatDate(c.date_of_birth)}</Field>
                  <Field label="Mobile">
                    {c.mobile_number ? (
                      <span className="inline-flex items-center gap-0.5">
                        <a href={`tel:+91${c.mobile_number}`} className="tabular text-primary hover:underline">
                          {c.mobile_number}
                        </a>
                        <CopyButton value={c.mobile_number} label="Copy mobile" className="h-6 w-6" />
                      </span>
                    ) : (
                      <span className="text-amber-700">Not added</span>
                    )}
                  </Field>
                  <Field label="Email">{c.email ?? "—"}</Field>
                  <Field label="Address" className="col-span-2">
                    {c.address ?? "—"}
                  </Field>
                </dl>
              ) : (
                <p className="text-sm text-amber-800">This policy is not linked to a customer profile. Open the policy to link one.</p>
              )}
            </section>

            <section className="rounded-xl border p-4">
              <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
                <Field label="Policy number">
                  <span className="inline-flex items-center gap-0.5">
                    <span className="tabular">{r.policy_number}</span>
                    <CopyButton value={r.policy_number} label="Copy policy number" className="h-6 w-6" />
                  </span>
                </Field>
                <Field label="Policyholder">{r.policyholder_name}</Field>
                <Field label="Plan/T/PT">{r.plan_term_premium_term ?? "—"}</Field>
                {planName(r) && <Field label="Plan name">{planName(r)}</Field>}
                <Field label="Policy status">
                  <PolicyStatusBadge policy={r} />
                </Field>
                <Field label="Premium">
                  {formatINR(r.premium_amount)} · {r.payment_mode ?? "—"}
                </Field>
                <Field label="Sum assured">{formatINR(r.sum_assured, true)}</Field>
                <Field label="Agency">{r.agency_code}</Field>
                <Field label="D.O.C.">{formatDate(r.date_of_commencement)}</Field>
                <Field label="Maturity">{formatDate(r.maturity_date)}</Field>
                <Field label="F.U.P. / due date">
                  <span className="inline-flex flex-wrap items-center gap-1.5">
                    <FupBadge fup={r.first_unpaid_premium} maturity={r.maturity_date} />
                    <span className="tabular text-xs text-muted-foreground">{formatDate(dueDateFromFup(r.first_unpaid_premium, r.date_of_commencement))}</span>
                  </span>
                </Field>
                {r.due_list_month && r.due_list_installments ? (
                  <Field label="Latest LIC due list" className="col-span-2 sm:col-span-3">
                    {formatMonth(r.due_list_month)} · {r.due_list_installments} installment(s) · {formatINR(r.due_list_total_premium)}
                  </Field>
                ) : null}
              </dl>
              <PremiumCalendar
                key={r.id}
                className="mt-4 border-t pt-4"
                fup={r.first_unpaid_premium}
                mode={r.payment_mode}
                doc={r.date_of_commencement}
                ppt={r.premium_paying_term}
                noPremiumDue={r.policy_status === "No premium due"}
              />
            </section>

            <details className="rounded-xl border p-3 text-sm">
              <summary className="cursor-pointer font-medium text-slate-700">Preview WhatsApp message</summary>
              <pre className="mt-2 whitespace-pre-wrap font-sans text-xs leading-relaxed text-slate-600">{messageFor(r, log.length + 1).text}</pre>
            </details>

            <DialogFooter className="flex-wrap gap-2">
              <Button variant="outline" asChild>
                <Link href={`/policies/${r.id}`}>
                  <ExternalLink /> Open policy
                </Link>
              </Button>
              {c && (
                <Button variant="outline" onClick={() => onEdit(r)}>
                  <Pencil /> Edit details
                </Button>
              )}
              <UpdateFupButton policyId={r.id} fup={r.first_unpaid_premium} mode={r.payment_mode} doc={r.date_of_commencement} />
              {done ? (
                <span className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-emerald-50 px-4 text-sm font-semibold text-emerald-700 ring-1 ring-emerald-200">
                  <CheckCircle2 className="h-4 w-4" /> {ordinal(round)} reminder done
                </span>
              ) : (
                <Button className="bg-emerald-600 text-white hover:bg-emerald-700" onClick={() => onSend(r)}>
                  <MessageCircle /> {log.length ? `Send ${ordinal(log.length + 1)} reminder` : "Send WhatsApp"}
                </Button>
              )}
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function EditCustomerDialog({
  row,
  onClose,
  onMobileChanged,
}: {
  row: ReminderRow | null;
  onClose: () => void;
  onMobileChanged: (customerId: string) => void;
}) {
  const router = useRouter();
  const [saving, start] = useSafeTransition();
  const c = row?.customer ?? null;

  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!c) return;
    const f = new FormData(e.currentTarget);
    const input = {
      full_name: String(f.get("full_name") ?? ""),
      date_of_birth: String(f.get("date_of_birth") ?? ""),
      mobile_number: String(f.get("mobile_number") ?? ""),
      email: String(f.get("email") ?? ""),
      address: String(f.get("address") ?? ""),
      is_active: c.is_active,
    };
    start(async () => {
      const res = await runOrQueue("updateCustomer", `Edit customer ${c.full_name}`, c.id, input);
      if (isQueued(res)) {
        toastQueued();
        onClose();
        return;
      }
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Customer details saved");
      onClose();
      const before = (c.mobile_number ?? "").replace(/\D/g, "");
      const after = input.mobile_number.replace(/\D/g, "");
      if (after && after !== before) onMobileChanged(c.id);
      else router.refresh();
    });
  };

  return (
    <Dialog open={!!row} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit customer details</DialogTitle>
          <DialogDescription>
            {row ? `Policy ${row.policy_number}. Changes apply to all policies of this customer and are saved in history.` : ""}
          </DialogDescription>
        </DialogHeader>
        {row && !c ? (
          <div className="space-y-3 text-sm">
            <p className="text-amber-800">This policy is not linked to a customer profile yet. Link it first, then you can add a mobile number.</p>
            <Button asChild>
              <Link href={`/policies/${row.id}`}>Open policy to link customer</Link>
            </Button>
          </div>
        ) : c ? (
          <form key={c.id} onSubmit={onSubmit} className="grid gap-3 sm:grid-cols-2" noValidate>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="r_full_name">Full name</Label>
              <Input id="r_full_name" name="full_name" defaultValue={c.full_name} required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="r_mobile">Mobile number</Label>
              <Input id="r_mobile" name="mobile_number" inputMode="numeric" placeholder="10-digit mobile" defaultValue={c.mobile_number ?? ""} autoFocus={!c.mobile_number} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="r_dob">Date of birth</Label>
              <DatePicker id="r_dob" name="date_of_birth" defaultValue={c.date_of_birth ?? ""} startOnYears max={new Date().toISOString().slice(0, 10)} />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="r_email">Email</Label>
              <Input id="r_email" name="email" type="email" defaultValue={c.email ?? ""} />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="r_address">Address</Label>
              <Textarea id="r_address" name="address" rows={2} defaultValue={c.address ?? ""} />
            </div>
            <DialogFooter className="sm:col-span-2">
              <Button type="button" variant="outline" asChild>
                <Link href={`/policies/${row!.id}/edit`}>Edit policy fields</Link>
              </Button>
              <Button type="submit" disabled={saving}>
                {saving && <Loader2 className="animate-spin" />} Save
              </Button>
            </DialogFooter>
          </form>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
