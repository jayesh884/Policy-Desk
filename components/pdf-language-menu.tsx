"use client";

import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { ChevronDown, FileDown, Languages } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils/cn";

export const PDF_LANGS = [
  { code: "en", label: "English", hint: "English" },
  { code: "hi", label: "हिन्दी", hint: "Hindi" },
  { code: "gu", label: "ગુજરાતી", hint: "Gujarati" },
] as const;
export type PdfLang = (typeof PDF_LANGS)[number]["code"];

/**
 * PDF button that asks for the document language first.
 * With `href` each choice downloads `href` + `lang=`; with `onPick` the caller handles it (e.g. a POST form).
 */
export function PdfLanguageMenu({
  href,
  onPick,
  label = "PDF",
  size = "default",
  variant = "outline",
  className,
}: {
  href?: string;
  onPick?: (lang: PdfLang) => void;
  label?: string;
  size?: "default" | "sm";
  variant?: "outline" | "default";
  className?: string;
}) {
  const withLang = (lang: PdfLang) => (href ? `${href}${href.includes("?") ? "&" : "?"}lang=${lang}` : "#");
  return (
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
          className="z-[90] min-w-[200px] rounded-xl border border-slate-200 bg-white p-1.5 shadow-[0_12px_32px_-8px_rgb(15_23_42/0.18)] data-[state=open]:animate-in data-[state=open]:fade-in-0"
        >
          <DropdownMenu.Label className="flex items-center gap-1.5 px-2.5 pb-1.5 pt-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
            <Languages className="h-3.5 w-3.5" /> PDF language
          </DropdownMenu.Label>
          {PDF_LANGS.map((l) => {
            const item = (
              <span className="flex w-full items-center justify-between gap-4">
                <span className="text-sm font-semibold text-slate-800">{l.label}</span>
                <span className="text-xs text-slate-400">{l.hint}</span>
              </span>
            );
            const cls = cn(
              "flex cursor-pointer select-none items-center rounded-lg px-2.5 py-2 outline-none transition-colors data-[highlighted]:bg-indigo-50 data-[highlighted]:text-indigo-700",
            );
            return href ? (
              <DropdownMenu.Item key={l.code} asChild className={cls}>
                <a href={withLang(l.code)} download>
                  {item}
                </a>
              </DropdownMenu.Item>
            ) : (
              <DropdownMenu.Item key={l.code} className={cls} onSelect={() => onPick?.(l.code)}>
                {item}
              </DropdownMenu.Item>
            );
          })}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
