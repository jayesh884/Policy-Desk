"use client";

import { useState } from "react";
import { Check, Copy, MessageCircle } from "lucide-react";
import { PdfLanguageMenu, type PdfExtra } from "@/components/pdf-language-menu";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { copyText } from "@/lib/utils/clipboard";

/** Copy-to-clipboard, WhatsApp share and PDF download for a customer or policy. */
export function ShareActions({
  text,
  whatsappHref,
  pdfHref,
  pdfExtras,
}: {
  text: string;
  whatsappHref: string;
  pdfHref?: string;
  /** Maturity / bonus / surrender / loan values present: the PDF asks which to print. */
  pdfExtras?: PdfExtra[];
}) {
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
      {pdfHref && <PdfLanguageMenu href={pdfHref} extras={pdfExtras} />}
    </>
  );
}
