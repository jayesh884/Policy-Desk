"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { toast } from "sonner";
import { ImageIcon, Languages, MessageCircle, PencilLine, Phone } from "lucide-react";
import type { Lang } from "@/lib/i18n/portal";
import { MSG_LANGS, type Composed, type MessageImage, type MessageKit } from "@/lib/messages/templates";
import { downloadImage, preloadImage, sendWhatsApp } from "@/lib/messages/send";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/primitives";
import { cn } from "@/lib/utils/cn";

/* ── Preferences remembered on this device: message language, "edit before sending" ── */
const LANG_KEY = "wa-message-lang";
const EDIT_KEY = "wa-message-edit-first";
const listeners = new Set<() => void>();
const read = <T,>(key: string, parse: (v: string | null) => T, fallback: T): T => {
  try {
    return parse(localStorage.getItem(key));
  } catch {
    return fallback;
  }
};
const write = (key: string, v: string) => {
  try {
    localStorage.setItem(key, v);
  } catch {
    /* private mode */
  }
  listeners.forEach((f) => f());
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
const readLang = (): Lang => read(LANG_KEY, (v) => (v === "hi" || v === "gu" ? v : "en"), "en");
const readEditFirst = (): boolean => read(EDIT_KEY, (v) => v === "1", false);

export const setMessageLang = (l: Lang) => write(LANG_KEY, l);
export const useMessageLang = (): Lang => useSyncExternalStore(subscribe, readLang, () => "en" as Lang);
export const useEditFirst = (): boolean => useSyncExternalStore(subscribe, readEditFirst, () => false);

/* ── Kit + composer ── */
/** Builds the message for a language (so the editor can switch language). */
export type MessageBuilder = (lang: Lang) => Composed;
type SendFn = (build: MessageBuilder, mobile: string | null | undefined, to?: string) => Promise<boolean>;

const Ctx = createContext<{ kit: MessageKit; send: SendFn } | null>(null);

function useDeliver(kit: MessageKit) {
  return useCallback(
    async (m: Composed, mobile: string | null | undefined, withImage = true) => {
      const image = withImage && m.image ? kit.images[m.image] ?? null : null;
      const res = await sendWhatsApp({ text: m.text, mobile, image, overlay: m.overlay });
      if (res === "opened-image-copied") toast.success("Chat opened and image copied — press Ctrl+V in the chat to attach it, then send.", { duration: 7000 });
      if (res === "opened-image-not-attached" && image)
        toast("Chat opened with the message. To add the image, save it and attach it from the gallery.", {
          duration: 9000,
          action: { label: "Save image", onClick: () => void downloadImage(image, m.overlay, "reminder.png") },
        });
      return true;
    },
    [kit],
  );
}

export function MessageKitProvider({ kit, children }: { kit: MessageKit; children: ReactNode }) {
  // Fetch the images early so the click → WhatsApp step is instant.
  useEffect(() => {
    for (const img of Object.values(kit.images)) if (img) preloadImage(img.url).catch(() => {});
  }, [kit]);
  const deliver = useDeliver(kit);
  const editFirst = useEditFirst();
  const lang = useMessageLang();
  const [job, setJob] = useState<{ build: MessageBuilder; mobile: string | null | undefined; to?: string; done: (sent: boolean) => void } | null>(null);

  const send: SendFn = useCallback(
    (build, mobile, to) => {
      if (!editFirst) return deliver(build(lang), mobile);
      return new Promise<boolean>((done) => setJob({ build, mobile, to, done }));
    },
    [deliver, editFirst, lang],
  );

  return (
    <Ctx.Provider value={{ kit, send }}>
      {children}
      <ComposerDialog
        job={job}
        kit={kit}
        onClose={(sent) => {
          job?.done(sent);
          setJob(null);
        }}
        deliver={deliver}
      />
    </Ctx.Provider>
  );
}

export function useMessageKit(): MessageKit {
  const k = useContext(Ctx);
  if (!k) throw new Error("MessageKitProvider missing");
  return k.kit;
}

/** send(build, mobile, name) → opens the customer's chat (after the editor when "Edit before sending" is on). */
export function useSendMessage(): SendFn {
  const k = useContext(Ctx);
  if (!k) throw new Error("MessageKitProvider missing");
  return k.send;
}

/* ── The editor shown before sending ── */
function ComposerDialog({
  job,
  kit,
  onClose,
  deliver,
}: {
  job: { build: MessageBuilder; mobile: string | null | undefined; to?: string } | null;
  kit: MessageKit;
  onClose: (sent: boolean) => void;
  deliver: (m: Composed, mobile: string | null | undefined, withImage?: boolean) => Promise<boolean>;
}) {
  const defaultLang = useMessageLang();
  const [lang, setLang] = useState<Lang>(defaultLang);
  const [text, setText] = useState("");
  const [withImage, setWithImage] = useState(true);
  const [composed, setComposed] = useState<Composed | null>(null);
  const touched = useRef(false);

  useEffect(() => {
    if (!job) return;
    const m = job.build(defaultLang);
    setLang(defaultLang);
    setComposed(m);
    setText(m.text);
    setWithImage(true);
    touched.current = false;
  }, [job, defaultLang]);

  const switchLang = (l: Lang) => {
    if (!job) return;
    if (touched.current && !confirm("Switching language replaces your edits with that language's message. Continue?")) return;
    const m = job.build(l);
    setLang(l);
    setComposed(m);
    setText(m.text);
    touched.current = false;
  };
  const image: MessageImage | null = composed?.image ? kit.images[composed.image] ?? null : null;

  return (
    <Dialog open={!!job} onOpenChange={(o) => !o && onClose(false)}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <PencilLine className="h-5 w-5 text-emerald-600" /> Edit message before sending
          </DialogTitle>
          <DialogDescription className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {job?.to && <span className="font-medium text-slate-700">{job.to}</span>}
            {job?.mobile ? (
              <span className="inline-flex items-center gap-1">
                <Phone className="h-3.5 w-3.5" /> +91 {job.mobile}
              </span>
            ) : (
              <span className="text-amber-700">No mobile number — WhatsApp will ask you to pick the chat</span>
            )}
          </DialogDescription>
        </DialogHeader>
        <div className="inline-flex self-start rounded-xl bg-slate-100 p-1" role="radiogroup" aria-label="Message language">
          {MSG_LANGS.map((l) => (
            <button
              key={l.code}
              type="button"
              role="radio"
              aria-checked={lang === l.code}
              onClick={() => switchLang(l.code)}
              className={cn("rounded-lg px-3 py-1.5 text-sm font-semibold transition-colors", lang === l.code ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800")}
            >
              {l.label}
            </button>
          ))}
        </div>
        <Textarea
          value={text}
          onChange={(e) => {
            touched.current = true;
            setText(e.target.value);
          }}
          rows={12}
          className="text-sm leading-relaxed"
          aria-label="Message"
        />
        {image && (
          <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" className="h-4 w-4 accent-emerald-600" checked={withImage} onChange={(e) => setWithImage(e.target.checked)} />
            <ImageIcon className="h-4 w-4 text-slate-400" /> Attach the reminder image
          </label>
        )}
        <p className="text-xs text-slate-500">This change is only for this message. To change the text for everyone, use WhatsApp Messages in the menu.</p>
        <DialogFooter>
          <Button variant="outline" onClick={() => onClose(false)}>
            Cancel
          </Button>
          <Button
            disabled={!text.trim() || !composed}
            onClick={async () => {
              if (!composed) return;
              await deliver({ ...composed, text: text.trim() }, job?.mobile, withImage);
              onClose(true);
            }}
            className="bg-emerald-600 text-white hover:bg-emerald-700"
          >
            <MessageCircle /> Open WhatsApp chat
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ── Header control: language + "edit before sending" ── */
export function MessageLangPicker({ className }: { className?: string }) {
  const lang = useMessageLang();
  const editFirst = useEditFirst();
  return (
    <div className={cn("inline-flex flex-wrap items-center gap-1.5", className)}>
      <div className="inline-flex items-center gap-1 rounded-xl bg-white p-1 ring-1 ring-slate-200" role="radiogroup" aria-label="WhatsApp message language">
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
      <button
        type="button"
        role="switch"
        aria-checked={editFirst}
        onClick={() => write(EDIT_KEY, editFirst ? "0" : "1")}
        title="Open an editor for every message before WhatsApp opens"
        className={cn(
          "inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold ring-1 transition-colors",
          editFirst ? "bg-emerald-50 text-emerald-800 ring-emerald-300" : "bg-white text-slate-600 ring-slate-200 hover:bg-slate-50",
        )}
      >
        <span className={cn("relative h-4 w-7 rounded-full transition-colors", editFirst ? "bg-emerald-500" : "bg-slate-300")}>
          <span className={cn("absolute top-0.5 h-3 w-3 rounded-full bg-white shadow transition-[left]", editFirst ? "left-3.5" : "left-0.5")} />
        </span>
        <PencilLine className="h-3.5 w-3.5" /> Edit before sending
      </button>
    </div>
  );
}
