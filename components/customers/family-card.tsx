"use client";

import { useSafeTransition } from "@/lib/hooks/use-safe-transition";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Crown, Loader2, Plus, Search, UserMinus, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle, Input } from "@/components/ui/primitives";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FupBadge } from "@/components/policies/fup-badge";
import { PolicyStatusBadge } from "@/components/policies/policy-status-badge";
import { cn } from "@/lib/utils/cn";
import { PdfLanguageMenu, type PdfExtra } from "@/components/pdf-language-menu";
import { formatDate, formatINR } from "@/lib/utils/format";
import type { StatusPolicy } from "@/lib/utils/policy-status";
import {
  addPoliciesToFamilyAction,
  makeFamilyHeadAction,
  removeFromFamilyAction,
  searchPoliciesForFamilyAction,
  type FamilyPolicyHit,
} from "@/app/(admin)/customers/actions";

export interface FamilyMember {
  id: string;
  full_name: string;
  date_of_birth: string | null;
  mobile_number: string | null;
  is_head: boolean;
  policy_count: number;
}

export interface FamilyPolicy extends StatusPolicy {
  id: string;
  policy_number: string;
  policyholder_name: string;
  customer_id: string | null;
  premium_amount: number | null;
  sum_assured: number | null;
}

const initials = (n: string) =>
  n
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();

export function FamilyCard({
  customerId,
  rootId,
  members,
  policies,
  pdfExtras,
}: {
  customerId: string;
  rootId: string;
  members: FamilyMember[];
  policies: FamilyPolicy[];
  pdfExtras?: PdfExtra[];
}) {
  const router = useRouter();
  const [pending, start] = useSafeTransition();
  const [open, setOpen] = useState(false);
  const head = members.find((m) => m.is_head);
  const hasFamily = members.length > 1;
  const me = members.find((m) => m.id === customerId);
  const nameOf = (id: string | null) => members.find((m) => m.id === id)?.full_name ?? "—";
  const totalSa = policies.reduce((a, p) => a + Number(p.sum_assured ?? 0), 0);

  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, done: string) =>
    start(async () => {
      const res = await fn();
      if (!res.ok) toast.error(res.error ?? "Something went wrong");
      else {
        toast.success(done);
        router.refresh();
      }
    });

  return (
    <Card className="mt-4">
      <CardHeader className="flex-row flex-wrap items-start justify-between gap-3 space-y-0">
        <div className="min-w-0">
          <CardTitle className="flex items-center gap-2">
            <Users className="h-[18px] w-[18px] text-indigo-600" /> Family
          </CardTitle>
          <CardDescription>
            {hasFamily
              ? `${members.length} members · ${policies.length} policies · total sum assured ${formatINR(totalSa, true)}${head ? ` · head: ${head.full_name}` : ""}`
              : "Group family members here. Each person keeps their own profile and portal login."}
          </CardDescription>
        </div>
        <div className="flex flex-wrap gap-2">
          {me && !me.is_head && hasFamily && (
            <Button variant="outline" size="sm" disabled={pending} onClick={() => run(() => makeFamilyHeadAction(customerId), `${me.full_name} is now the family head`)}>
              <Crown /> Mark as family head
            </Button>
          )}
          <Button size="sm" onClick={() => setOpen(true)}>
            <Plus /> Add family policies
          </Button>
          {hasFamily && <PdfLanguageMenu href={`/customers/${customerId}/family-export`} extras={pdfExtras} label="Family PDF" size="sm" />}
        </div>
      </CardHeader>

      {hasFamily && (
        <CardContent className="space-y-4">
          <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {members.map((m) => (
              <li
                key={m.id}
                className={cn(
                  "flex items-center gap-3 rounded-xl border px-3 py-2.5",
                  m.is_head ? "border-amber-200 bg-amber-50/60" : "border-slate-200",
                  m.id === customerId && "ring-2 ring-indigo-200",
                )}
              >
                <span
                  className={cn(
                    "flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[13px] font-semibold",
                    m.is_head ? "bg-amber-100 text-amber-700" : "bg-indigo-100 text-indigo-700",
                  )}
                >
                  {m.is_head ? <Crown className="h-5 w-5" /> : initials(m.full_name)}
                </span>
                <div className="min-w-0 flex-1">
                  <Link href={`/customers/${m.id}`} className="block truncate text-sm font-semibold text-slate-900 hover:underline">
                    {m.full_name}
                  </Link>
                  <p className="text-xs text-muted-foreground">
                    {m.is_head ? "Family head · " : ""}DOB {formatDate(m.date_of_birth)} · {m.policy_count} {m.policy_count === 1 ? "policy" : "policies"}
                  </p>
                </div>
                {!m.is_head && (
                  <div className="flex shrink-0 gap-1">
                    <button
                      type="button"
                      title="Make family head"
                      disabled={pending}
                      onClick={() => run(() => makeFamilyHeadAction(m.id), `${m.full_name} is now the family head`)}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-amber-600 hover:bg-amber-50"
                    >
                      <Crown className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      title="Remove from family"
                      disabled={pending}
                      onClick={() => run(() => removeFromFamilyAction(m.id), `${m.full_name} removed from the family`)}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    >
                      <UserMinus className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>

          <div className="overflow-hidden rounded-xl border">
            <p className="border-b bg-slate-50/70 px-4 py-2 text-xs font-semibold uppercase tracking-wide text-slate-500">All family policies</p>
            <ul className="divide-y">
              {policies.map((p) => (
                <li key={p.id}>
                  <Link href={`/policies/${p.id}`} className={cn(
                      "flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 text-sm hover:bg-muted/40",
                      p.manual_status && "bg-red-50/80 shadow-[inset_3px_0_0_rgb(239_68_68)] hover:bg-red-50",
                    )}
                  >
                    <span className="tabular w-24 font-medium text-indigo-600">{p.policy_number}</span>
                    <span className="min-w-0 flex-1 truncate">
                      {p.policyholder_name}
                      <span className="text-xs text-muted-foreground"> · {nameOf(p.customer_id)}</span>
                    </span>
                    <span className="tabular text-xs text-muted-foreground">
                      {p.payment_mode ?? "—"} {formatINR(p.premium_amount)}
                    </span>
                    <FupBadge fup={p.first_unpaid_premium} maturity={p.maturity_date} marked={p.manual_status} />
                    <PolicyStatusBadge policy={p} />
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </CardContent>
      )}

      <AddFamilyDialog
        open={open}
        onOpenChange={setOpen}
        rootId={rootId}
        onAdd={(ids) =>
          new Promise<void>((resolve) =>
            start(async () => {
              const res = await addPoliciesToFamilyAction(customerId, ids);
              if (!res.ok) toast.error(res.error);
              else {
                toast.success(
                  `${res.data!.added} member${res.data!.added === 1 ? "" : "s"} added to the family${
                    res.data!.skipped.length ? ` · not linked yet: ${res.data!.skipped.join(", ")}` : ""
                  }`,
                );
                setOpen(false);
                router.refresh();
              }
              resolve();
            }),
          )
        }
        busy={pending}
      />
    </Card>
  );
}

function AddFamilyDialog({
  open,
  onOpenChange,
  rootId,
  onAdd,
  busy,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  rootId: string;
  onAdd: (policyIds: string[]) => Promise<void>;
  busy: boolean;
}) {
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(false);
  const [hits, setHits] = useState<FamilyPolicyHit[]>([]);
  const [picked, setPicked] = useState<Map<string, FamilyPolicyHit>>(new Map());

  useEffect(() => {
    if (!open) {
      setQ("");
      setHits([]);
      setPicked(new Map());
    }
  }, [open]);

  useEffect(() => {
    if (q.trim().length < 2) {
      setHits([]);
      return;
    }
    let cancelled = false;
    setLoading(true);
    const t = setTimeout(async () => {
      try {
        const r = await searchPoliciesForFamilyAction(q);
        if (!cancelled) setHits(r);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [q]);

  const inFamily = (h: FamilyPolicyHit) => h.customer_id === rootId || h.family_head_id === rootId;
  const toggle = (h: FamilyPolicyHit) =>
    setPicked((m) => {
      const next = new Map(m);
      if (next.has(h.id)) next.delete(h.id);
      else next.set(h.id, h);
      return next;
    });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {/* Fixed-height column: only the results list scrolls (no second scrollbar on the dialog). */}
      <DialogContent className="flex h-[min(88dvh,720px)] flex-col gap-3 overflow-y-hidden sm:max-w-xl">
        <DialogHeader className="shrink-0">
          <DialogTitle>Add family policies</DialogTitle>
          <DialogDescription>
            Search by policy number or name and tick every policy of the family members. Their owners join this family; each keeps their own
            profile, DOB and portal login.
          </DialogDescription>
        </DialogHeader>
        <div className="relative shrink-0">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Policy number or name, e.g. Pandey" className="pl-9" autoFocus />
          {loading && <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center"><Loader2 className="h-4 w-4 animate-spin text-muted-foreground" /></span>}
        </div>

        {picked.size > 0 && (
          <div className="flex shrink-0 flex-wrap gap-1.5">
            <span className="self-center text-xs font-semibold text-slate-500">{picked.size} selected:</span>
            {[...picked.values()].slice(0, 6).map((h) => (
              <button
                key={h.id}
                type="button"
                onClick={() => toggle(h)}
                className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-700 ring-1 ring-indigo-200 hover:bg-indigo-100"
                title="Remove from selection"
              >
                {h.policy_number} · {h.customer_name ?? h.policyholder_name} ×
              </button>
            ))}
            {picked.size > 6 && <span className="self-center text-xs font-medium text-indigo-700">+{picked.size - 6} more</span>}
          </div>
        )}

        <ul className="min-h-0 flex-1 divide-y overflow-y-auto overscroll-contain rounded-xl border">
          {hits.length === 0 && (
            <li className="px-4 py-6 text-center text-sm text-muted-foreground">{q.trim().length < 2 ? "Type at least 2 characters" : loading ? "Searching…" : "No policies found"}</li>
          )}
          {hits.map((h) => {
            const already = inFamily(h);
            const checked = picked.has(h.id);
            const disabled = already || !h.customer_id;
            return (
              <li key={h.id}>
                {/* The whole row is the checkbox (no hidden <input>: focusing one made the dialog jump). */}
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={checked}
                  disabled={disabled}
                  onClick={() => toggle(h)}
                  className={cn(
                    "flex w-full items-center gap-3 px-3 py-2.5 text-left text-sm outline-none hover:bg-muted/40 focus-visible:bg-indigo-50/60",
                    disabled && "cursor-not-allowed opacity-60",
                  )}
                >
                  <span
                    className={cn(
                      "flex h-5 w-5 shrink-0 items-center justify-center rounded border",
                      checked ? "border-indigo-600 bg-indigo-600 text-white" : "border-slate-300 bg-white",
                    )}
                  >
                    {checked && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="tabular font-medium">{h.policy_number}</span> · {h.policyholder_name}
                    <span className="block text-xs text-muted-foreground">
                      {h.customer_name ? `Customer: ${h.customer_name} · DOB ${formatDate(h.date_of_birth)}` : "Not linked to a customer"}
                    </span>
                  </span>
                  {already ? (
                    <Badge variant="success">In this family</Badge>
                  ) : h.family_head_id ? (
                    <Badge variant="warning">In another family</Badge>
                  ) : null}
                </button>
              </li>
            );
          })}
        </ul>

        <DialogFooter className="shrink-0">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button disabled={!picked.size || busy} onClick={() => onAdd([...picked.keys()])}>
            {busy && <Loader2 className="animate-spin" />} Add {picked.size || ""} to family
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
