"use client";

import { useSafeTransition } from "@/lib/hooks/use-safe-transition";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  ArrowRightLeft,
  Baby,
  Check,
  CheckCircle2,
  ChevronLeft,
  CloudOff,
  FileDown,
  ListChecks,
  Loader2,
  UserRound,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils/cn";
import { Items } from "./lead-fields";
import { ConvertDialog, ExportPdfDialog } from "./lead-actions";
import { completeLeadAction, saveLeadAction } from "@/app/(admin)/leads/actions";
import { STATUS_STYLE } from "@/lib/leads/status";
import { fullName, problems, sec, sectionsFor, type Ctx, type LeadData, type LeadKind, type LeadStatus, type Values } from "@/lib/leads/schema";


type SaveState = "saved" | "saving" | "offline" | "error";

/** Copies what was already typed into later screens (parents' names, spouse) without overwriting. */
function autofill(sectionId: string, data: LeadData): Values | null {
  const p = sec({ kind: "ADULT", data }, "personal");
  const v = data[sectionId] ?? {};
  if (sectionId === "familyHistory" || sectionId === "childFamily") {
    const rows: Values[] = v.members ?? [];
    const pick = (rel: string) =>
      sectionId === "familyHistory"
        ? rel === "Father" ? p.fatherName : p.motherName
        : p.relationWithChild === rel ? fullName(p) : undefined;
    let changed = false;
    const next = rows.map((r) => {
      if ((r.relation === "Father" || r.relation === "Mother") && !r.name && pick(r.relation)) {
        changed = true;
        return { ...r, name: pick(r.relation) };
      }
      return r;
    });
    return changed ? { ...v, members: next } : null;
  }
  if (sectionId === "female" && !v.husbandName && p.spouseName) return { ...v, husbandName: p.spouseName };
  return null;
}

export function LeadWizard({
  lead,
  agencyCodes,
}: {
  lead: { id: string; kind: LeadKind; status: LeadStatus; data: LeadData; updated_at: string; customer_id: string | null; policy_id: string | null };
  agencyCodes: string[];
}) {
  const router = useRouter();
  const storeKey = `lead-draft:${lead.id}`;
  const [data, setData] = useState<LeadData>(lead.data);
  const [status, setStatus] = useState<LeadStatus>(lead.status);
  const [save, setSave] = useState<SaveState>("saved");
  const [stepId, setStepId] = useState<string>("personal");
  const [jumpOpen, setJumpOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [convertOpen, setConvertOpen] = useState(false);
  const [completing, startComplete] = useSafeTransition();
  const first = useRef(true);
  const top = useRef<HTMLDivElement>(null);

  const ctx: Ctx = useMemo(() => ({ kind: lead.kind, data }), [lead.kind, data]);
  const sections = useMemo(() => sectionsFor(ctx), [ctx]);
  const missing = useMemo(() => problems(ctx), [ctx]);
  const steps = [...sections.map((s) => s.id), "summary"];
  const index = Math.max(0, steps.indexOf(stepId));
  const section = sections.find((s) => s.id === stepId) ?? null;
  const missingBy = (id: string) => missing.filter((m) => m.section === id).length;

  /* ── Offline copy: a newer local draft (saved while offline) wins over the server copy. ── */
  useEffect(() => {
    try {
      const raw = localStorage.getItem(storeKey);
      if (!raw) return;
      const local = JSON.parse(raw) as { at: number; data: LeadData };
      if (local.at > Date.parse(lead.updated_at)) {
        setData(local.data);
        toast.info("Restored changes saved on this phone while offline");
      } else localStorage.removeItem(storeKey);
    } catch {
      /* storage unavailable */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const push = useCallback(
    async (d: LeadData) => {
      setSave("saving");
      try {
        const res = await saveLeadAction(lead.id, d);
        if (!res.ok) {
          setSave("error");
          toast.error(res.error);
          return;
        }
        setStatus(res.data!.status as LeadStatus);
        setSave("saved");
        try {
          localStorage.removeItem(storeKey);
        } catch {
          /* ignore */
        }
      } catch {
        setSave("offline"); // network down: the local copy stays until it syncs
      }
    },
    [lead.id, storeKey],
  );

  /* ── Auto-save after every change (debounced); local copy first so nothing is lost offline. ── */
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    try {
      localStorage.setItem(storeKey, JSON.stringify({ at: Date.now(), data }));
    } catch {
      /* ignore */
    }
    setSave("saving");
    const t = setTimeout(() => push(data), 800);
    return () => clearTimeout(t);
  }, [data, push, storeKey]);

  useEffect(() => {
    const retry = () => save === "offline" && push(data);
    window.addEventListener("online", retry);
    return () => window.removeEventListener("online", retry);
  }, [save, data, push]);

  const go = (id: string) => {
    const filled = autofill(id, data);
    if (filled) setData((d) => ({ ...d, [id]: filled }));
    setStepId(id);
    setJumpOpen(false);
    requestAnimationFrame(() => top.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };
  const setSection = (id: string, v: Values) => setData((d) => ({ ...d, [id]: v }));

  const complete = () =>
    startComplete(async () => {
      if (save !== "saved") await push(data);
      const res = await completeLeadAction(lead.id);
      if (!res.ok) return void toast.error(res.error);
      setStatus("COMPLETED");
      toast.success("Lead marked completed");
      router.refresh();
    });

  const name = (lead.kind === "CHILD" ? String(sec(ctx, "child").fullName ?? "") : fullName(sec(ctx, "personal"))) || "New lead";
  const pct = Math.round(((index + 1) / steps.length) * 100);
  const st = STATUS_STYLE[status];

  const JumpList = ({ onPick }: { onPick: (id: string) => void }) => (
    <ol className="space-y-1">
      {sections.map((s, n) => {
        const m = missingBy(s.id);
        const active = s.id === stepId;
        return (
          <li key={s.id}>
            <button
              type="button"
              onClick={() => onPick(s.id)}
              aria-current={active ? "step" : undefined}
              className={cn(
                "flex min-h-12 w-full items-center gap-3 rounded-lg px-3 text-left text-[15px] transition-colors lg:min-h-11 lg:text-sm",
                active ? "bg-neutral-900 text-white" : "text-neutral-700 hover:bg-neutral-100",
              )}
            >
              <span
                className={cn(
                  "flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold",
                  m === 0 ? "bg-emerald-500 text-white" : active ? "bg-white/20 text-white" : "bg-neutral-200 text-neutral-600",
                )}
              >
                {m === 0 ? <Check className="h-3.5 w-3.5" /> : n + 1}
              </span>
              <span className="min-w-0 flex-1 truncate font-medium">{s.title(ctx)}</span>
              {m > 0 && <span className={cn("shrink-0 rounded-full px-1.5 text-[11px] font-semibold", active ? "bg-white/20" : "bg-amber-100 text-amber-800")}>{m}</span>}
            </button>
          </li>
        );
      })}
      <li>
        <button
          type="button"
          onClick={() => onPick("summary")}
          className={cn("flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-left text-sm font-medium transition-colors", stepId === "summary" ? "bg-neutral-900 text-white" : "text-neutral-700 hover:bg-neutral-100")}
        >
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-blue-600 text-white">
            <ListChecks className="h-3.5 w-3.5" />
          </span>
          Summary & export
        </button>
      </li>
    </ol>
  );

  return (
    <div ref={top} className="scroll-mt-20">
      {/* Header */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Button variant="ghost" size="sm" asChild className="-ml-2">
          <Link href="/leads">
            <ChevronLeft /> Leads
          </Link>
        </Button>
        <span className="ml-auto inline-flex items-center gap-1.5 text-xs text-neutral-500" aria-live="polite">
          {save === "saving" && (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" /> Saving…
            </>
          )}
          {save === "saved" && (
            <>
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> Saved
            </>
          )}
          {save === "offline" && (
            <>
              <CloudOff className="h-3.5 w-3.5 text-amber-600" /> Offline — saved on this phone
            </>
          )}
          {save === "error" && (
            <>
              <AlertCircle className="h-3.5 w-3.5 text-rose-600" /> Not saved
            </>
          )}
        </span>
      </div>

      <div className="relative mb-5 overflow-hidden rounded-2xl bg-gradient-to-br from-blue-600 via-blue-600 to-teal-500 p-4 text-white shadow-[0_14px_30px_-18px_rgb(37_99_235/0.8)] sm:p-5">
        <div aria-hidden className="pointer-events-none absolute -right-6 -top-6 opacity-15">
          {lead.kind === "CHILD" ? <Baby className="h-32 w-32" /> : <UserRound className="h-32 w-32" />}
        </div>
        <div className="relative flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-xs font-medium ring-1 ring-white/25">
            {lead.kind === "CHILD" ? "Child · Form 360" : "Adult · Form 300"}
          </span>
          <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1", st.cls)}>{st.label}</span>
        </div>
        <h1 className="relative mt-2 truncate text-xl font-semibold tracking-[-0.02em] sm:text-2xl">{name}</h1>
        <div className="relative mt-3 flex items-center gap-3">
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/20" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Progress">
            <div className="h-full rounded-full bg-white transition-[width] duration-300 motion-reduce:transition-none" style={{ width: `${pct}%` }} />
          </div>
          <span className="tabular shrink-0 text-xs font-medium text-white/90">
            Step {index + 1} of {steps.length}
          </span>
        </div>
      </div>

      <div className="lg:grid lg:grid-cols-[260px_minmax(0,1fr)] lg:gap-6">
        <aside className="hidden lg:block">
          <div className="sticky top-6 rounded-xl border border-neutral-200 bg-white p-2">
            <JumpList onPick={go} />
          </div>
        </aside>

        <div className="min-w-0">
          <Button variant="outline" className="mb-3 h-12 w-full justify-between gap-3 lg:hidden" onClick={() => setJumpOpen(true)}>
            <span className="flex min-w-0 items-center gap-2">
              <ListChecks className="shrink-0" /> <span className="truncate">{section ? section.title(ctx) : "Summary & export"}</span>
            </span>
            <span className="shrink-0 text-xs text-neutral-500">All sections</span>
          </Button>

          <div className="rounded-xl border border-neutral-200 bg-white">
            <div className="h-1 rounded-t-xl bg-gradient-to-r from-blue-500 via-teal-500 to-emerald-500" />
            <div className="p-3.5 min-[390px]:p-4 sm:p-6">
              {section ? (
                <>
                  <div className="mb-5 flex items-start justify-between gap-3">
                    <h2 className="text-lg font-semibold tracking-[-0.02em] text-neutral-950 sm:text-xl">{section.title(ctx)}</h2>
                    {missingBy(section.id) > 0 ? (
                      <span className="shrink-0 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800 ring-1 ring-amber-200">{missingBy(section.id)} left</span>
                    ) : (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 ring-1 ring-emerald-200">
                        <Check className="h-3.5 w-3.5" /> Done
                      </span>
                    )}
                  </div>
                  <Items items={section.items} v={data[section.id] ?? {}} ctx={ctx} path={section.id} leadId={lead.id} onChange={(v) => setSection(section.id, v)} />
                </>
              ) : (
                <Summary
                  missing={missing}
                  titleOf={(id) => sections.find((s) => s.id === id)?.title(ctx) ?? id}
                  onJump={go}
                  status={status}
                  completing={completing}
                  onComplete={complete}
                  onExport={() => setExportOpen(true)}
                  onConvert={() => setConvertOpen(true)}
                  customerId={lead.customer_id}
                />
              )}
            </div>
          </div>

          {/* Back / Next: sticks above the phone's bottom navigation. */}
          <div className="sticky bottom-[calc(5.25rem+env(safe-area-inset-bottom))] z-20 mt-4 md:bottom-4">
            <div className="flex gap-2 rounded-xl border border-neutral-200 bg-white/95 p-2 shadow-[0_10px_30px_-12px_rgb(0_0_0/0.25)] backdrop-blur">
              <Button variant="outline" className="h-12 flex-1 md:h-11" disabled={index === 0} onClick={() => go(steps[index - 1])}>
                <ArrowLeft /> Back
              </Button>
              {index < steps.length - 1 ? (
                <Button className="h-12 flex-[1.4] bg-blue-600 hover:bg-blue-700 md:h-11" onClick={() => go(steps[index + 1])}>
                  Next <ArrowRight />
                </Button>
              ) : (
                <Button className="h-12 flex-[1.4] bg-blue-600 hover:bg-blue-700 md:h-11" onClick={() => setExportOpen(true)}>
                  <FileDown /> Export PDF
                </Button>
              )}
            </div>
          </div>
        </div>
      </div>

      <Dialog open={jumpOpen} onOpenChange={setJumpOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Sections</DialogTitle>
          </DialogHeader>
          <JumpList onPick={go} />
        </DialogContent>
      </Dialog>
      <ExportPdfDialog
        leadId={lead.id}
        name={name}
        open={exportOpen}
        onOpenChange={(o) => {
          setExportOpen(o);
          if (!o) router.refresh();
        }}
      />
      <ConvertDialog leadId={lead.id} agencyCodes={agencyCodes} open={convertOpen} onOpenChange={setConvertOpen} />
    </div>
  );
}

function Summary({
  missing,
  titleOf,
  onJump,
  status,
  completing,
  onComplete,
  onExport,
  onConvert,
  customerId,
}: {
  missing: { section: string; label: string }[];
  titleOf: (id: string) => string;
  onJump: (id: string) => void;
  status: LeadStatus;
  completing: boolean;
  onComplete: () => void;
  onExport: () => void;
  onConvert: () => void;
  customerId: string | null;
}) {
  const groups = [...new Set(missing.map((m) => m.section))];
  return (
    <div>
      <h2 className="text-lg font-semibold tracking-[-0.02em] text-neutral-950 sm:text-xl">Summary & export</h2>
      {missing.length === 0 ? (
        <p className="mt-3 flex items-start gap-2 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800 ring-1 ring-emerald-200">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> Every required field and Yes/No question is answered.
        </p>
      ) : (
        <div className="mt-3 rounded-lg bg-amber-50 p-3 ring-1 ring-amber-200">
          <p className="flex items-center gap-2 text-sm font-semibold text-amber-900">
            <AlertCircle className="h-4 w-4" /> {missing.length} answer{missing.length === 1 ? "" : "s"} still missing
          </p>
          <p className="mt-0.5 text-xs text-amber-800">LIC does not accept blank answers. Tap a section to fill it.</p>
          <ul className="mt-3 space-y-2">
            {groups.map((g) => (
              <li key={g}>
                <button type="button" onClick={() => onJump(g)} className="w-full rounded-lg bg-white p-3 text-left ring-1 ring-amber-200 transition-colors hover:bg-amber-50">
                  <span className="flex items-center justify-between gap-2 text-sm font-semibold text-neutral-900">
                    {titleOf(g)} <ArrowRight className="h-4 w-4 text-amber-700" />
                  </span>
                  <span className="mt-1 block text-xs text-neutral-600">
                    {missing
                      .filter((m) => m.section === g)
                      .slice(0, 6)
                      .map((m) => m.label)
                      .join(" · ")}
                    {missing.filter((m) => m.section === g).length > 6 ? " · …" : ""}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-5 grid gap-2 sm:grid-cols-2">
        <Button className="h-12 bg-emerald-600 hover:bg-emerald-700 md:h-11" disabled={missing.length > 0 || status !== "DRAFT" || completing} onClick={onComplete}>
          {completing ? <Loader2 className="animate-spin" /> : <CheckCircle2 />} {status === "DRAFT" ? "Mark as completed" : "Completed"}
        </Button>
        <Button className="h-12 bg-blue-600 hover:bg-blue-700 md:h-11" onClick={onExport}>
          <FileDown /> Export to PDF
        </Button>
        {status === "CONVERTED" && customerId ? (
          <Button variant="outline" className="h-12 sm:col-span-2 md:h-11" asChild>
            <Link href={`/customers/${customerId}`}>
              <UserRound /> Open converted customer
            </Link>
          </Button>
        ) : (
          <Button variant="outline" className="h-12 sm:col-span-2 md:h-11" onClick={onConvert}>
            <ArrowRightLeft /> Convert lead to policy
          </Button>
        )}
      </div>
      <p className="mt-3 text-xs text-neutral-500">The PDF can be exported any time; unanswered required fields print as “NOT FILLED”.</p>
    </div>
  );
}
