"use client";

import { useState } from "react";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { Check, ChevronDown, FileDown, Languages } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils/cn";
import { VALUE_LABEL, VALUE_PARAM, type ValueKind } from "@/lib/policy-values";

export const PDF_LANGS = [
  { code: "en", label: "English", hint: "English" },
  { code: "hi", label: "हिन्दी", hint: "Hindi" },
  { code: "gu", label: "ગુજરાતી", hint: "Gujarati" },
] as const;
export type PdfLang = (typeof PDF_LANGS)[number]["code"];

/** A value some policy in the PDF has; `on` = ticked by default (shown to the customer). */
export type PdfExtra = { kind: ValueKind; on: boolean };

/**
 * PDF button that asks for the document language first.
 * With `href` each choice downloads `href` + `lang=`; with `onPick` the caller handles it (e.g. a POST form).
 * With `extras` (maturity / bonus / surrender / loan present in the policies), a dialog then asks which of
 * them to print, and the download adds `show=`.
 */
export function PdfLanguageMenu({
  href,
  onPick,
  extras = [],
  label = "PDF",
  size = "default",
  variant = "outline",
  className,
}: {
  href?: string;
  onPick?: (lang: PdfLang) => void;
  extras?: PdfExtra[];
  label?: string;
  size?: "default" | "sm";
  variant?: "outline" | "default";
  className?: string;
}) {
  const [asking, setAsking] = useState<PdfLang | null>(null);
  const withLang = (lang: PdfLang) => (href ? `${href}${href.includes("?") ? "&" : "?"}lang=${lang}` : "#");
  const ask = !!href && extras.length > 0;
  return (
    <>
      <DropdownMenu.Root>
        <DropdownMenu.Trigger asChild>
          <Button variant={variant} size={size} className={className}>
            <FileDown /> {label}
            <ChevronDown className="opacity-60" />
          </Button>
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content
            align="end"
            sideOffset={6}
            collisionPadding={12}
            className="z-[90] min-w-[200px] rounded-lg border border-neutral-200 bg-white p-1 shadow-[0_12px_32px_-12px_rgb(0_0_0/0.25)] data-[state=open]:animate-in data-[state=open]:fade-in-0"
          >
            <DropdownMenu.Label className="flex items-center gap-1.5 px-2.5 pb-1.5 pt-1 text-xs font-medium text-neutral-500">
              <Languages className="h-3.5 w-3.5" /> PDF language
            </DropdownMenu.Label>
            {PDF_LANGS.map((l) => {
              const item = (
                <span className="flex w-full items-center justify-between gap-4">
                  <span className="text-sm font-medium text-neutral-800">{l.label}</span>
                  <span className="text-xs text-neutral-400">{l.hint}</span>
                </span>
              );
              const cls = "flex cursor-pointer select-none items-center rounded-md px-2.5 py-2 outline-none transition-colors data-[highlighted]:bg-neutral-100";
              return href && !ask ? (
                <DropdownMenu.Item key={l.code} asChild className={cls}>
                  <a href={withLang(l.code)} download>
                    {item}
                  </a>
                </DropdownMenu.Item>
              ) : (
                <DropdownMenu.Item key={l.code} className={cls} onSelect={() => (ask ? setAsking(l.code) : onPick?.(l.code))}>
                  {item}
                </DropdownMenu.Item>
              );
            })}
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
      {ask && <ExtrasDialog lang={asking} extras={extras} href={asking ? withLang(asking) : "#"} onClose={() => setAsking(null)} />}
    </>
  );
}

function ExtrasDialog({ lang, extras, href, onClose }: { lang: PdfLang | null; extras: PdfExtra[]; href: string; onClose: () => void }) {
  const [picked, setPicked] = useState<Set<ValueKind>>(new Set());
  const [prevLang, setPrevLang] = useState<PdfLang | null>(null);
  // Each time the dialog opens, start from what the customer is allowed to see.
  if (lang !== prevLang) {
    setPrevLang(lang);
    if (lang) setPicked(new Set(extras.filter((e) => e.on).map((e) => e.kind)));
  }
  const show = extras.filter((e) => picked.has(e.kind)).map((e) => VALUE_PARAM[e.kind]).join(",");
  const url = show ? `${href}&show=${show}` : href;
  const flip = (k: ValueKind) =>
    setPicked((s) => {
      const n = new Set(s);
      if (n.has(k)) n.delete(k);
      else n.add(k);
      return n;
    });

  return (
    <Dialog open={!!lang} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>What should the PDF show?</DialogTitle>
          <DialogDescription>
            These policies have values below. Ticked ones are printed in the PDF. Ticked by default: the ones you show to the customer.
          </DialogDescription>
        </DialogHeader>
        <div role="group" className="grid gap-2">
          {extras.map((e) => {
            const on = picked.has(e.kind);
            return (
              <button
                key={e.kind}
                type="button"
                role="checkbox"
                aria-checked={on}
                onClick={() => flip(e.kind)}
                className={cn(
                  "flex items-center gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors",
                  on ? "border-neutral-900 bg-neutral-50" : "border-neutral-200 hover:bg-neutral-50",
                )}
              >
                <span className={cn("flex h-5 w-5 shrink-0 items-center justify-center rounded border", on ? "border-neutral-900 bg-neutral-900 text-white" : "border-neutral-300 bg-white")}>
                  {on && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
                </span>
                <span className="min-w-0 flex-1 text-sm font-medium text-neutral-900">{VALUE_LABEL[e.kind]}</span>
                <span className="text-xs text-neutral-400">{e.on ? "Shown to customer" : "Hidden from customer"}</span>
              </button>
            );
          })}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          {/* Navigate in code with the URL captured now: the route answers "attachment", so the page stays and the PDF downloads. */}
          <Button
            onClick={() => {
              const target = url;
              onClose();
              window.location.assign(target);
            }}
          >
            <FileDown /> Download PDF
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
