"use client";

import { useSafeTransition } from "@/lib/hooks/use-safe-transition";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { Baby, Copy, FileDown, Loader2, MoreVertical, Pencil, Plus, Printer, Trash2, UserRound } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmDialog, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils/cn";
import { createLeadAction, deleteLeadAction, duplicateLeadAction } from "@/app/(admin)/leads/actions";
import { ExportPdfDialog } from "./lead-actions";
import type { LeadKind } from "@/lib/leads/schema";

/** "+ Create New Lead": first question is Adult or Child. */
export function NewLeadButton({ className, size = "default", label = "Create New Lead" }: { className?: string; size?: "default" | "lg" | "sm"; label?: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, start] = useSafeTransition();
  const [picked, setPicked] = useState<LeadKind | null>(null);
  const create = (kind: LeadKind) => {
    setPicked(kind);
    start(async () => {
      const res = await createLeadAction(kind);
      if (!res.ok) {
        toast.error(res.error);
        setPicked(null);
        return;
      }
      router.push(`/leads/${res.data!.id}`);
    });
  };
  const choices = [
    { kind: "ADULT" as const, icon: UserRound, title: "Adult policy", sub: "Form 300 · own life, age 18+", tone: "from-blue-500 to-blue-600" },
    { kind: "CHILD" as const, icon: Baby, title: "Child policy", sub: "Form 360 · parent proposes for a minor", tone: "from-pink-500 to-rose-500" },
  ];
  return (
    <>
      <Button size={size} className={cn("bg-blue-600 hover:bg-blue-700", className)} onClick={() => setOpen(true)}>
        <Plus /> {label}
      </Button>
      <Dialog open={open} onOpenChange={(o) => !pending && setOpen(o)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New lead – policy type</DialogTitle>
            <DialogDescription>Who is the policy for?</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            {choices.map((c) => (
              <button
                key={c.kind}
                type="button"
                disabled={pending}
                onClick={() => create(c.kind)}
                className={cn(
                  "group relative flex min-h-[132px] flex-col justify-end overflow-hidden rounded-xl bg-gradient-to-br p-4 text-left text-white shadow-[0_12px_28px_-16px_rgb(0_0_0/0.5)] transition-transform hover:-translate-y-0.5 disabled:opacity-70 motion-reduce:transition-none",
                  c.tone,
                )}
              >
                <c.icon aria-hidden className="absolute -right-3 -top-3 h-24 w-24 opacity-20" />
                {pending && picked === c.kind ? <Loader2 className="relative mb-2 h-6 w-6 animate-spin" /> : <c.icon className="relative mb-2 h-6 w-6" />}
                <span className="relative text-lg font-semibold">{c.title}</span>
                <span className="relative text-xs text-white/85">{c.sub}</span>
              </button>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Edit / Duplicate / Delete / Export PDF for one lead row. */
export function LeadRowMenu({ id, name }: { id: string; name: string }) {
  const router = useRouter();
  const [pending, start] = useSafeTransition();
  const [exportOpen, setExportOpen] = useState(false);
  const duplicate = () =>
    start(async () => {
      const res = await duplicateLeadAction(id);
      if (!res.ok) return void toast.error(res.error);
      toast.success("Lead duplicated (photos are not copied)");
      router.push(`/leads/${res.data!.id}`);
    });
  const remove = () =>
    start(async () => {
      const res = await deleteLeadAction(id);
      if (!res.ok) return void toast.error(res.error);
      toast.success("Lead deleted");
      router.refresh();
    });
  const item = "flex min-h-11 cursor-pointer items-center gap-2.5 rounded-md px-3 text-sm outline-none data-[highlighted]:bg-neutral-100";
  return (
    <>
      <DropdownMenu.Root>
        <DropdownMenu.Trigger asChild>
          <Button variant="ghost" size="icon" className="h-11 w-11 shrink-0" aria-label={`Actions for ${name}`} disabled={pending}>
            {pending ? <Loader2 className="animate-spin" /> : <MoreVertical />}
          </Button>
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content align="end" sideOffset={4} collisionPadding={12} className="z-50 min-w-[190px] rounded-lg border border-neutral-200 bg-white p-1 shadow-[0_12px_32px_-12px_rgb(0_0_0/0.25)]">
            <DropdownMenu.Item asChild className={item}>
              <Link href={`/leads/${id}`}>
                <Pencil className="h-4 w-4 text-blue-600" /> Edit
              </Link>
            </DropdownMenu.Item>
            <DropdownMenu.Item className={item} onSelect={() => setExportOpen(true)}>
              <FileDown className="h-4 w-4 text-emerald-600" /> Export PDF
            </DropdownMenu.Item>
            <DropdownMenu.Item className={item} onSelect={duplicate}>
              <Copy className="h-4 w-4 text-amber-600" /> Duplicate
            </DropdownMenu.Item>
            <DropdownMenu.Separator className="my-1 h-px bg-neutral-100" />
            <ConfirmDialog
              trigger={
                <button type="button" className={cn(item, "w-full text-rose-600 hover:bg-rose-50")}>
                  <Trash2 className="h-4 w-4" /> Delete
                </button>
              }
              title="Delete this lead?"
              description={`${name || "This lead"} and its photos will be deleted permanently.`}
              confirmLabel="Delete"
              destructive
              onConfirm={remove}
            />
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
      <ExportPdfDialog
        leadId={id}
        name={name}
        open={exportOpen}
        onOpenChange={(o) => {
          setExportOpen(o);
          if (!o) router.refresh();
        }}
      />
    </>
  );
}

/** Empty printable form (Adult / Child) to fill by hand. */
export function BlankFormButton({ className }: { className?: string }) {
  const item = "flex min-h-12 cursor-pointer items-center gap-3 rounded-md px-3 text-sm outline-none data-[highlighted]:bg-neutral-100";
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <Button variant="outline" className={className}>
          <Printer /> Blank form PDF
        </Button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={6} collisionPadding={12} className="z-50 min-w-[250px] rounded-lg border border-neutral-200 bg-white p-1 shadow-[0_12px_32px_-12px_rgb(0_0_0/0.25)]">
          <DropdownMenu.Label className="px-3 pb-1 pt-1.5 text-xs font-medium text-neutral-500">Print and fill by hand</DropdownMenu.Label>
          <DropdownMenu.Item asChild className={item}>
            <a href="/leads/blank-form?kind=ADULT" download>
              <span className="flex h-8 w-8 items-center justify-center rounded-md bg-blue-50 text-blue-600">
                <UserRound className="h-4 w-4" />
              </span>
              <span>
                <span className="block font-medium text-neutral-900">Adult policy</span>
                <span className="block text-xs text-neutral-500">Form 300</span>
              </span>
            </a>
          </DropdownMenu.Item>
          <DropdownMenu.Item asChild className={item}>
            <a href="/leads/blank-form?kind=CHILD" download>
              <span className="flex h-8 w-8 items-center justify-center rounded-md bg-pink-50 text-pink-600">
                <Baby className="h-4 w-4" />
              </span>
              <span>
                <span className="block font-medium text-neutral-900">Child policy</span>
                <span className="block text-xs text-neutral-500">Form 360</span>
              </span>
            </a>
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
