"use client";

import { useState } from "react";
import { Check, Copy, FileDown, MessageCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* fall back below */
  }
  // Fallback for http:// on LAN / older mobile browsers.
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.setAttribute("readonly", "");
  ta.style.position = "fixed";
  ta.style.opacity = "0";
  document.body.appendChild(ta);
  ta.select();
  ta.setSelectionRange(0, text.length);
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {
    ok = false;
  }
  document.body.removeChild(ta);
  return ok;
}

/** Copy-to-clipboard, WhatsApp share and PDF download for a customer or policy. */
export function ShareActions({ text, whatsappHref, pdfHref }: { text: string; whatsappHref: string; pdfHref?: string }) {
  const [copied, setCopied] = useState(false);

  const onCopy = async () => {
    if (await copyText(text)) {
      setCopied(true);
      toast.success("Details copied — paste them in WhatsApp or anywhere");
      setTimeout(() => setCopied(false), 2000);
    } else {
      toast.error("Could not copy automatically. Please try again.");
    }
  };

  return (
    <>
      <Button variant="outline" onClick={onCopy} aria-live="polite">
        {copied ? <Check className="text-emerald-600" /> : <Copy />}
        {copied ? "Copied!" : "Copy details"}
      </Button>
      <Button variant="outline" asChild>
        <a href={whatsappHref} target="_blank" rel="noopener noreferrer">
          <MessageCircle className="text-emerald-600" /> WhatsApp
        </a>
      </Button>
      {pdfHref && (
        <Button variant="outline" asChild>
          <a href={pdfHref} download>
            <FileDown /> PDF
          </a>
        </Button>
      )}
    </>
  );
}
