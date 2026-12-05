"use client";
import { isQueued, runOrQueue, toastQueued } from "@/lib/offline/outbox";

import { useSafeTransition } from "@/lib/hooks/use-safe-transition";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import * as Switch from "@radix-ui/react-switch";
import { ChevronDown, Eye, EyeOff, Landmark, Loader2, Pencil, Plus, RotateCcw, Trash2, Wallet } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle, Input, Label } from "@/components/ui/primitives";
import { ConfirmDialog, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DatePicker } from "@/components/ui/date-picker";
import { formatDate, formatINR } from "@/lib/utils/format";
import { todayIst } from "@/lib/utils/policy-status";
import { cn } from "@/lib/utils/cn";
import { VALUE_KINDS, VALUE_LABEL, currentValues, sortEntries, type ValueEntry, type ValueKind } from "@/lib/policy-values";
import { deleteValueEntryAction, saveValueEntryAction } from "@/app/(admin)/policies/value-actions";

const TONE: Record<ValueKind, { bar: string; chip: string; on: string }> = {
  MATURITY: { bar: "bg-blue-500", chip: "bg-blue-50 text-blue-600 ring-blue-100", on: "border-blue-300 bg-blue-50/40" },
  BONUS: { bar: "bg-emerald-500", chip: "bg-emerald-50 text-emerald-600 ring-emerald-100", on: "border-emerald-300 bg-emerald-50/40" },
  SURRENDER: { bar: "bg-amber-500", chip: "bg-amber-50 text-amber-600 ring-amber-100", on: "border-amber-300 bg-amber-50/40" },
  LOAN: { bar: "bg-rose-500", chip: "bg-rose-50 text-rose-600 ring-rose-100", on: "border-rose-300 bg-rose-50/40" },
};

const HINT: Record<ValueKind, string> = {
  MATURITY: "Amount payable on maturity",
  BONUS: "Bonus accrued as on a date",
  SURRENDER: "Surrender value as on a date",
  LOAN: "Loan taken and interest up to a date",
};

/** Agent-only card: values with history, and a per-kind switch for what the customer sees. */
export function PolicyValuesCard({
  policyId,
  entries,
  shown,
  importedMaturity,
  loanClosedOn,
}: {
  policyId: string;
  entries: ValueEntry[];
  shown: Record<ValueKind, boolean>;
  importedMaturity: number | null;
  loanClosedOn: string | null;
}) {
  // The loan stays visible to the agent after it is closed (currentValues drops it for customers).
  const current = currentValues({ maturity_amount: importedMaturity }, entries);
  return (
    <Card className="mt-4">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-600 ring-1 ring-amber-100">
            <Wallet className="h-4 w-4" />
          </span>
          Maturity, bonus, surrender & loan
        </CardTitle>
        <CardDescription>
          Each update is saved with its date and kept in history. Switch on <strong className="font-medium text-foreground">Customer</strong> to show
          that value on the customer&apos;s portal and statement; you always see everything.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-4">
          {VALUE_KINDS.map((k) => (
            <ValuePanel
              key={k}
              policyId={policyId}
              kind={k}
              entries={sortEntries(entries.filter((e) => e.kind === k))}
              current={current[k] ?? null}
              shown={shown[k]}
              imported={k === "MATURITY" && !entries.some((e) => e.kind === "MATURITY") && !!current.MATURITY}
              loanClosedOn={k === "LOAN" ? loanClosedOn : null}
            />
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

function ValuePanel({
  policyId,
  kind,
  entries,
  current,
  shown,
  imported,
  loanClosedOn,
}: {
  policyId: string;
  kind: ValueKind;
  entries: ValueEntry[];
  current: ReturnType<typeof currentValues>[ValueKind] | null;
  shown: boolean;
  imported: boolean;
  loanClosedOn: string | null;
}) {
  const router = useRouter();
  const [pending, start] = useSafeTransition();
  const [dialog, setDialog] = useState<{ entry: ValueEntry | null } | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const closed = kind === "LOAN" && !!loanClosedOn;

  const toggle = (on: boolean) =>
    start(async () => {
      const res = await runOrQueue("setValueVisibility", `${VALUE_LABEL[kind]} ${on ? "shown" : "hidden"}`, policyId, kind, on);
      if (isQueued(res)) return toastQueued();
      if (!res.ok) return void toast.error(res.error);
      toast.success(`${VALUE_LABEL[kind]} ${on ? "shown to" : "hidden from"} the customer`);
      router.refresh();
    });

  const setClosed = (on: boolean) =>
    start(async () => {
      const res = await runOrQueue("setLoanClosed", on ? "Loan marked closed" : "Loan reopened", policyId, on ? todayIst() : null);
      if (isQueued(res)) return toastQueued();
      if (!res.ok) return void toast.error(res.error);
      toast.success(on ? "Loan marked closed" : "Loan reopened");
      router.refresh();
    });

  const remove = (e: ValueEntry) =>
    start(async () => {
      const res = await deleteValueEntryAction(e.id, policyId);
      if (!res.ok) return void toast.error(res.error);
      toast.success("Entry deleted");
      router.refresh();
    });

  return (
    <div className={cn("relative flex min-w-0 flex-col overflow-hidden rounded-lg border p-4", shown ? TONE[kind].on : "border-neutral-200")}>
      <span aria-hidden className={cn("absolute inset-x-0 top-0 h-1", TONE[kind].bar)} />
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-sm font-semibold text-neutral-950">
            <span className={cn("flex h-6 w-6 items-center justify-center rounded-md ring-1", TONE[kind].chip)}>
              {kind === "LOAN" ? <Landmark className="h-3.5 w-3.5" /> : <Wallet className="h-3.5 w-3.5" />}
            </span>
            {VALUE_LABEL[kind]}
          </p>
          <p className="text-xs text-neutral-500">{HINT[kind]}</p>
        </div>
        <label className="flex shrink-0 cursor-pointer items-center gap-1.5 text-xs font-medium text-neutral-600" title="Show to the customer">
          {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : shown ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5 text-neutral-400" />}
          Customer
          <Switch.Root
            checked={shown}
            disabled={pending}
            onCheckedChange={toggle}
            aria-label={`Show ${VALUE_LABEL[kind]} to the customer`}
            className={cn(
              "relative h-5 w-9 shrink-0 rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50",
              shown ? TONE[kind].bar : "bg-neutral-300",
            )}
          >
            <Switch.Thumb className="block h-4 w-4 translate-x-0.5 rounded-full bg-white shadow transition-transform data-[state=checked]:translate-x-[18px]" />
          </Switch.Root>
        </label>
      </div>

      <div className="mt-4 flex-1">
        {current ? (
          <>
            <p className={cn("tabular text-2xl font-semibold tracking-[-0.03em]", closed ? "text-neutral-400 line-through" : "text-neutral-950")}>
              {formatINR(current.amount)}
            </p>
            {kind === "LOAN" ? (
              <dl className="mt-1.5 space-y-0.5 text-xs text-neutral-500">
                <div>Loan date: <span className="font-medium text-neutral-800">{formatDate(current.loan_date)}</span></div>
                <div>
                  Interest till {formatDate(current.as_on)}: <span className="font-medium text-neutral-800">{formatINR(current.interest_amount)}</span>
                </div>
              </dl>
            ) : (
              <p className="mt-1 text-xs text-neutral-500">{current.as_on ? `As on ${formatDate(current.as_on)}` : "From LIC data (agent app)"}</p>
            )}
            {closed && (
              <Badge variant="success" className="mt-2">
                Closed on {formatDate(loanClosedOn)}
              </Badge>
            )}
            {!shown && <p className="mt-2 text-[11px] text-neutral-400">Not shown to the customer</p>}
          </>
        ) : (
          <p className="text-sm text-neutral-400">Not added yet</p>
        )}
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        <Button size="sm" variant={current ? "outline" : "default"} disabled={pending} onClick={() => setDialog({ entry: null })}>
          {current ? <Pencil /> : <Plus />} {current ? (imported ? "Set value" : "Update") : "Add"}
        </Button>
        {kind === "LOAN" && current && (
          closed ? (
            <Button size="sm" variant="ghost" disabled={pending} onClick={() => setClosed(false)}>
              <RotateCcw /> Reopen
            </Button>
          ) : (
            <ConfirmDialog
              trigger={
                <Button size="sm" variant="ghost" disabled={pending}>
                  Mark closed
                </Button>
              }
              title="Mark loan closed?"
              description="Use this when the loan is fully repaid. The customer will no longer see it; the history stays here."
              confirmLabel="Mark closed"
              onConfirm={() => setClosed(true)}
            />
          )
        )}
        {entries.length > 0 && (
          <Button size="sm" variant="ghost" onClick={() => setShowHistory((s) => !s)} aria-expanded={showHistory}>
            History ({entries.length}) <ChevronDown className={cn("transition-transform", showHistory && "rotate-180")} />
          </Button>
        )}
      </div>

      {showHistory && entries.length > 0 && (
        <ol className="mt-3 divide-y divide-neutral-100 border-t border-neutral-100">
          {entries.map((e, i) => (
            <li key={e.id} className="flex items-start gap-2 py-2.5">
              <div className="min-w-0 flex-1 text-xs">
                <p className="text-neutral-500">
                  {formatDate(e.as_on)}
                  {i === 0 && <span className="ml-1.5 rounded bg-neutral-900 px-1 py-px text-[10px] font-medium text-white">Current</span>}
                </p>
                <p className="tabular text-sm font-semibold text-neutral-950">{formatINR(e.amount)}</p>
                {kind === "LOAN" && (
                  <p className="text-neutral-500">
                    Loan {formatDate(e.loan_date)} · interest {formatINR(e.interest_amount)}
                  </p>
                )}
                {e.note && <p className="mt-0.5 break-words text-neutral-500">“{e.note}”</p>}
                {e.updated_at && <p className="text-[10.5px] text-neutral-400">Corrected {formatDate(e.updated_at)}</p>}
              </div>
              <Button size="icon" variant="ghost" className="h-8 w-8 md:h-7 md:w-7" title="Correct this entry" onClick={() => setDialog({ entry: e })}>
                <Pencil />
              </Button>
              <ConfirmDialog
                trigger={
                  <Button size="icon" variant="ghost" className="h-8 w-8 text-neutral-400 hover:text-red-600 md:h-7 md:w-7" title="Delete this entry" disabled={pending}>
                    <Trash2 />
                  </Button>
                }
                title="Delete this entry?"
                description={`${VALUE_LABEL[kind]} ${formatINR(e.amount)} as on ${formatDate(e.as_on)} will be removed from the history.`}
                confirmLabel="Delete"
                destructive
                onConfirm={() => remove(e)}
              />
            </li>
          ))}
        </ol>
      )}

      <ValueEntryDialog
        open={!!dialog}
        onOpenChange={(o) => !o && setDialog(null)}
        policyId={policyId}
        kind={kind}
        entry={dialog?.entry ?? null}
        prefill={current}
      />
    </div>
  );
}

function ValueEntryDialog({
  open,
  onOpenChange,
  policyId,
  kind,
  entry,
  prefill,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  policyId: string;
  kind: ValueKind;
  /** Correcting this entry; null = a new value. */
  entry: ValueEntry | null;
  prefill: ReturnType<typeof currentValues>[ValueKind] | null;
}) {
  const router = useRouter();
  const [pending, start] = useSafeTransition();
  const [amount, setAmount] = useState("");
  const [interest, setInterest] = useState("");
  const [loanDate, setLoanDate] = useState("");
  const [asOn, setAsOn] = useState("");
  const [note, setNote] = useState("");
  const loan = kind === "LOAN";

  useEffect(() => {
    if (!open) return;
    const src = entry ?? prefill;
    setAmount(src ? String(src.amount) : "");
    setInterest(src?.interest_amount != null ? String(src.interest_amount) : "");
    setLoanDate(src?.loan_date ?? "");
    // A new value is fixed for the day it is entered.
    setAsOn(entry ? entry.as_on : todayIst());
    setNote(entry?.note ?? "");
  }, [open, entry, prefill]);

  const save = () =>
    start(async () => {
      const res = await saveValueEntryAction(
        {
          policyId,
          kind,
          amount: amount.trim() as unknown as number,
          interest_amount: loan && interest.trim() !== "" ? (interest.trim() as unknown as number) : null,
          loan_date: loan ? loanDate || null : null,
          as_on: asOn,
          note,
        },
        entry?.id,
      );
      if (!res.ok) return void toast.error(res.error, { duration: 8000 });
      toast.success(entry ? "Entry corrected" : `${VALUE_LABEL[kind]} saved`);
      onOpenChange(false);
      router.refresh();
    });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{entry ? `Correct ${VALUE_LABEL[kind].toLowerCase()} entry` : `${VALUE_LABEL[kind]}: new value`}</DialogTitle>
          <DialogDescription>
            {entry
              ? "Fixes a mistake in this entry. To record a newer figure, use Update instead so the history is kept."
              : "Saved as a new entry with its as-on date. Earlier values stay in the history."}
          </DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-4 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="pv-amount">{loan ? "Loan amount (₹)" : "Amount (₹)"}</Label>
            <Input id="pv-amount" inputMode="decimal" required autoFocus value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ""))} placeholder="0" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pv-ason">As on date</Label>
            <DatePicker id="pv-ason" value={asOn} onChange={setAsOn} required />
          </div>
          {loan && (
            <>
              <div className="space-y-1.5">
                <Label htmlFor="pv-loandate">Date of loan</Label>
                <DatePicker id="pv-loandate" value={loanDate} onChange={setLoanDate} required max={asOn || undefined} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pv-interest">Interest till as-on date (₹)</Label>
                <Input id="pv-interest" inputMode="decimal" value={interest} onChange={(e) => setInterest(e.target.value.replace(/[^\d.]/g, ""))} placeholder="0" />
              </div>
            </>
          )}
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="pv-note">Note (only you see this)</Label>
            <Input id="pv-note" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. From LIC branch statement" />
          </div>
          <DialogFooter className="sm:col-span-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending || !amount || !asOn || (loan && !loanDate)}>
              {pending && <Loader2 className="animate-spin" />} {entry ? "Save correction" : "Save"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
