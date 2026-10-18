"use client";

import { createContext, useContext, useEffect, useSyncExternalStore, type ReactNode } from "react";
import { toast } from "sonner";
import { Languages } from "lucide-react";
import type { Lang } from "@/lib/i18n/portal";
import { MSG_LANGS, type Composed, type MessageKit } from "@/lib/messages/templates";
import { preloadImage, sendWhatsApp } from "@/lib/messages/send";
import { cn } from "@/lib/utils/cn";

/* Templates + images for WhatsApp messages, shared by every send button on a page. */
const Ctx = createContext<MessageKit | null>(null);

export function MessageKitProvider({ kit, children }: { kit: MessageKit; children: ReactNode }) {
  // Fetch the images early so the click → WhatsApp step is instant.
  useEffect(() => {
    for (const img of Object.values(kit.images)) if (img) preloadImage(img.url).catch(() => {});
  }, [kit]);
  return <Ctx.Provider value={kit}>{children}</Ctx.Provider>;
}

export function useMessageKit(): MessageKit {
  const k = useContext(Ctx);
  if (!k) throw new Error("MessageKitProvider missing");
  return k;
}

/* Message language, remembered on this device for every page. */
const KEY = "wa-message-lang";
const listeners = new Set<() => void>();
const readLang = (): Lang => {
  try {
    const v = localStorage.getItem(KEY);
    return v === "hi" || v === "gu" ? v : "en";
  } catch {
    return "en";
  }
};
export function setMessageLang(l: Lang) {
  try {
    localStorage.setItem(KEY, l);
  } catch {
    /* private mode */
  }
  listeners.forEach((f) => f());
}
export function useMessageLang(): Lang {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    readLang,
    () => "en" as Lang,
  );
}

export function MessageLangPicker({ className }: { className?: string }) {
  const lang = useMessageLang();
  return (
    <div className={cn("inline-flex items-center gap-1 rounded-xl bg-white p-1 ring-1 ring-slate-200", className)} role="radiogroup" aria-label="WhatsApp message language">
      <span className="flex items-center gap-1 px-1.5 text-xs font-semibold text-slate-500">
        <Languages className="h-3.5 w-3.5" /> Message
      </span>
      {MSG_LANGS.map((l) => (
        <button
          key={l.code}
          type="button"
          role="radio"
          aria-checked={lang === l.code}
          onClick={() => setMessageLang(l.code)}
          className={cn(
            "rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors",
            lang === l.code ? "bg-emerald-600 text-white shadow-sm" : "text-slate-600 hover:bg-emerald-50 hover:text-emerald-700",
          )}
        >
          {l.label}
        </button>
      ))}
    </div>
  );
}

/** Sends a composed message (with the type's image if one is set) and explains what happened. */
export function useSendMessage() {
  const kit = useMessageKit();
  return async (m: Composed, mobile: string | null | undefined): Promise<boolean> => {
    const image = m.image ? kit.images[m.image] ?? null : null;
    try {
      const res = await sendWhatsApp({ text: m.text, mobile, image, overlay: m.overlay });
      if (res === "cancelled") return false;
      if (res === "opened-image-copied") toast.success("Image copied — in the WhatsApp chat press Ctrl+V to attach it, then send.", { duration: 7000 });
      else if (image && res === "opened") toast.message("Message opened in WhatsApp. The image could not be attached automatically on this device.");
      return true;
    } catch (e) {
      toast.error(`Could not prepare the image: ${(e as Error).message}. Sending text only.`);
      await sendWhatsApp({ text: m.text, mobile });
      return true;
    }
  };
}
