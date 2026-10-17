"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils/cn";
import { copyText } from "@/lib/utils/clipboard";

/**
 * Small icon button that copies `value` (e.g. a policy number).
 * Safe inside links/clickable rows: it stops the click from bubbling.
 */
export function CopyButton({
  value,
  label = "Copy",
  copiedLabel = "Copied!",
  toastText,
  className,
}: {
  value: string;
  label?: string;
  copiedLabel?: string;
  toastText?: string;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);

  const onClick = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (await copyText(value)) {
      setCopied(true);
      toast.success(toastText ?? `${value} — ${copiedLabel}`);
      setTimeout(() => setCopied(false), 1500);
    } else {
      toast.error("Could not copy. Please try again.");
    }
  };

  return (
    <button
      type="button"
      onClick={onClick}
      title={copied ? copiedLabel : `${label} ${value}`}
      aria-label={copied ? copiedLabel : `${label} ${value}`}
      className={cn(
        "inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md align-middle text-slate-400 transition-colors hover:bg-indigo-50 hover:text-indigo-600",
        copied && "text-emerald-600 hover:bg-emerald-50 hover:text-emerald-600",
        className,
      )}
    >
      {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
    </button>
  );
}
