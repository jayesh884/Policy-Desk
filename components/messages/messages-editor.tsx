"use client";
import { isQueued, runOrQueue, toastQueued } from "@/lib/offline/outbox";

import { useSafeTransition } from "@/lib/hooks/use-safe-transition";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, ImagePlus, Loader2, RotateCcw, Save, Trash2, Type } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle, Textarea } from "@/components/ui/primitives";
import { cn } from "@/lib/utils/cn";
import type { Lang } from "@/lib/i18n/portal";
import {
  benefitMessage,
  birthdayMessage,
  DEFAULT_TEMPLATES,
  IMAGE_INFO,
  IMAGE_KINDS,
  MSG_LANGS,
  PLACEHOLDER_HELP,
  premiumMessage,
  SAMPLE,
  TEMPLATE_INFO,
  TEMPLATE_KINDS,
  type Composed,
  type ImageKind,
  type MessageImage,
  type TemplateKind,
  type TemplateSet,
} from "@/lib/messages/templates";
import { composeImage } from "@/lib/messages/send";
import { removeMessageImageAction, resetTemplateAction, setMessageImageOverlayAction, uploadMessageImageAction } from "@/app/(admin)/messages/actions";

function preview(set: TemplateSet, kind: TemplateKind, lang: Lang): Composed {
  const month = new Date().toISOString().slice(0, 7) + "-01";
  switch (kind) {
    case "premium_overdue":
      return premiumMessage(set, lang, { ...SAMPLE.premium, first_unpaid_premium: "2024-01-01" }, month, 2);
    case "followup":
    case "premium_due":
      return premiumMessage(set, lang, SAMPLE.premium, "2026-10-01", kind === "followup" ? 2 : 1);
    case "birthday":
      return birthdayMessage(set, lang, SAMPLE.birthday.name, SAMPLE.birthday.turning);
    case "survival_benefit":
      return benefitMessage(set, lang, { kind: "sb", ...SAMPLE.benefit });
    case "maturity":
      return benefitMessage(set, lang, { kind: "maturity", ...SAMPLE.benefit });
  }
}

/** WhatsApp formatting in the preview: *bold*, _italic_. */
function WaText({ text }: { text: string }) {
  const parts = text.split(/(\*[^*\n]+\*|_[^_\n]+_)/g);
  return (
    <>
      {parts.map((p, i) =>
        p.startsWith("*") && p.endsWith("*") && p.length > 2 ? (
          <strong key={i}>{p.slice(1, -1)}</strong>
        ) : p.startsWith("_") && p.endsWith("_") && p.length > 2 ? (
          <em key={i}>{p.slice(1, -1)}</em>
        ) : (
          <span key={i}>{p}</span>
        ),
      )}
    </>
  );
}

function ImagePreview({ image, overlay, className }: { image: MessageImage; overlay: string[]; className?: string }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let url: string | null = null;
    let live = true;
    composeImage(image, overlay)
      .then((b) => {
        url = URL.createObjectURL(b);
        if (live) setSrc(url);
      })
      .catch(() => live && setSrc(image.url));
    return () => {
      live = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [image, overlay.join("|")]); // eslint-disable-line react-hooks/exhaustive-deps
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt="" className={cn("mb-1.5 w-full rounded-lg", className)} />
  ) : (
    <div className="mb-1.5 aspect-video w-full animate-pulse rounded-lg bg-emerald-100" />
  );
}

export function MessagesEditor({ templates, images, edited }: { templates: TemplateSet; images: Partial<Record<ImageKind, MessageImage>>; edited: string[] }) {
  const router = useRouter();
  const [kind, setKind] = useState<TemplateKind>("premium_due");
  const [lang, setLang] = useState<Lang>("en");
  const [drafts, setDrafts] = useState<TemplateSet>(templates);
  const [pending, start] = useSafeTransition();
  const area = useRef<HTMLTextAreaElement>(null);

  useEffect(() => setDrafts(templates), [templates]);

  const draft = drafts[kind][lang];
  const saved = templates[kind][lang];
  const dirty = draft !== saved;
  const isEdited = edited.includes(`${kind}:${lang}`);
  const info = TEMPLATE_INFO[kind];
  const sample = preview(drafts, kind, lang);
  const image = info.image ? images[info.image] : undefined;

  const setDraft = (v: string) => setDrafts((d) => ({ ...d, [kind]: { ...d[kind], [lang]: v } }));
  const insert = (ph: string) => {
    const el = area.current;
    const token = `{${ph}}`;
    if (!el) return setDraft(draft + token);
    const [a, b] = [el.selectionStart, el.selectionEnd];
    setDraft(draft.slice(0, a) + token + draft.slice(b));
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(a + token.length, a + token.length);
    });
  };
  const save = () =>
    start(async () => {
      const r = await runOrQueue("saveTemplate", `${info.label} message text`, kind, lang, draft);
      if (isQueued(r)) return toastQueued();
      if (!r.ok) return void toast.error(r.error);
      toast.success(`${info.label} (${MSG_LANGS.find((l) => l.code === lang)!.label}) saved`);
      router.refresh();
    });
  const reset = () =>
    start(async () => {
      const r = await resetTemplateAction(kind, lang);
      if (!r.ok) return void toast.error(r.error);
      setDraft(DEFAULT_TEMPLATES[kind][lang]);
      toast.success("Back to the default text");
      router.refresh();
    });

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-3">
          <CardTitle>Message texts</CardTitle>
          <CardDescription>Pick a message and a language, edit, then Save. Words in {"{curly braces}"} are filled in for each customer.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Message type">
            {TEMPLATE_KINDS.map((k) => {
              const n = edited.filter((e) => e.startsWith(`${k}:`)).length;
              return (
                <button
                  key={k}
                  role="tab"
                  aria-selected={kind === k}
                  onClick={() => setKind(k)}
                  className={cn(
                    "rounded-full px-3.5 py-1.5 text-sm font-semibold ring-1 transition-colors",
                    kind === k ? "bg-indigo-600 text-white ring-indigo-600" : "bg-white text-slate-600 ring-slate-200 hover:bg-indigo-50 hover:text-indigo-700",
                  )}
                >
                  {TEMPLATE_INFO[k].label}
                  {n > 0 && <span className={cn("ml-1.5 rounded-full px-1.5 text-[10px]", kind === k ? "bg-white/25" : "bg-amber-100 text-amber-800")}>edited</span>}
                </button>
              );
            })}
          </div>

          <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
            <div className="min-w-0 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex rounded-xl bg-slate-100 p-1" role="tablist" aria-label="Language">
                  {MSG_LANGS.map((l) => (
                    <button
                      key={l.code}
                      role="tab"
                      aria-selected={lang === l.code}
                      onClick={() => setLang(l.code)}
                      className={cn("rounded-lg px-3 py-1.5 text-sm font-semibold transition-colors", lang === l.code ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800")}
                    >
                      {l.label}
                      {edited.includes(`${kind}:${l.code}`) && <span className="ml-1 inline-block h-1.5 w-1.5 rounded-full bg-amber-500 align-middle" />}
                    </button>
                  ))}
                </div>
                <span className="text-xs text-slate-500">{info.hint}</span>
              </div>

              <Textarea ref={area} value={draft} onChange={(e) => setDraft(e.target.value)} rows={kind === "followup" ? 3 : 16} className="font-[inherit] text-sm leading-relaxed" />

              {info.placeholders.length > 0 && (
                <div>
                  <p className="mb-1.5 flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    <Type className="h-3.5 w-3.5" /> Insert
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {info.placeholders.map((ph) => (
                      <button
                        key={ph}
                        type="button"
                        onClick={() => insert(ph)}
                        title={PLACEHOLDER_HELP[ph]}
                        className="rounded-md bg-indigo-50 px-2 py-1 font-mono text-xs text-indigo-700 ring-1 ring-indigo-100 transition-colors hover:bg-indigo-100"
                      >
                        {`{${ph}}`}
                      </button>
                    ))}
                  </div>
                  <p className="mt-2 text-xs text-slate-500">Hover a chip to see what it becomes. *text* is bold and _text_ is italic in WhatsApp.</p>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2">
                <Button onClick={save} disabled={pending || !dirty}>
                  {pending ? <Loader2 className="animate-spin" /> : <Save />} Save
                </Button>
                {dirty && (
                  <Button variant="outline" onClick={() => setDraft(saved)} disabled={pending}>
                    Undo changes
                  </Button>
                )}
                {isEdited && (
                  <Button variant="ghost" onClick={reset} disabled={pending}>
                    <RotateCcw /> Reset to default
                  </Button>
                )}
                {isEdited ? <Badge variant="warning">Your text</Badge> : <Badge variant="neutral">Default text</Badge>}
                {dirty && <span className="text-xs font-medium text-amber-700">Not saved yet</span>}
              </div>
            </div>

            <div className="min-w-0">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Preview (sample customer)</p>
              <div className="rounded-2xl bg-[#e7ddd3] bg-[radial-gradient(circle_at_1px_1px,rgb(0_0_0/0.05)_1px,transparent_0)] bg-[length:14px_14px] p-3">
                <div className="ml-auto max-w-[94%] rounded-xl rounded-tr-sm bg-[#d9fdd3] p-2 text-[13px] leading-relaxed text-slate-900 shadow-sm">
                  {image && <ImagePreview image={image} overlay={sample.overlay} />}
                  <p className="whitespace-pre-wrap break-words px-1">
                    <WaText text={sample.text} />
                  </p>
                  <p className="mt-0.5 flex items-center justify-end gap-1 px-1 text-[10px] text-slate-500">
                    10:30 <Check className="h-3 w-3 text-sky-500" />
                  </p>
                </div>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      <ImagesCard images={images} />
    </div>
  );
}

function ImagesCard({ images }: { images: Partial<Record<ImageKind, MessageImage>> }) {
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle>Images with the message</CardTitle>
        <CardDescription>
          One image per reminder type (PNG, JPG or WebP, up to 3 MB; a square or 4:5 poster works best). On a phone the image and the text are shared together. On a
          computer the image is copied and the customer&apos;s chat opens — press Ctrl+V in the chat to attach it.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {IMAGE_KINDS.map((k) => (
          <ImageSlot key={k} kind={k} image={images[k]} />
        ))}
      </CardContent>
    </Card>
  );
}

function ImageSlot({ kind, image }: { kind: ImageKind; image?: MessageImage }) {
  const router = useRouter();
  const [pending, start] = useSafeTransition();
  const input = useRef<HTMLInputElement>(null);
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, ok: string) =>
    start(async () => {
      const r = await fn();
      if (!r.ok) return void toast.error(r.error ?? "Failed");
      toast.success(ok);
      router.refresh();
    });
  const onFile = (f: File | undefined) => {
    if (!f) return;
    const form = new FormData();
    form.set("kind", kind);
    form.set("file", f);
    run(() => uploadMessageImageAction(form), `${IMAGE_INFO[kind]} image saved`);
    if (input.current) input.current.value = "";
  };
  return (
    <div className="flex flex-col rounded-2xl border border-slate-200 p-3 transition-shadow hover:shadow-md">
      <p className="mb-2 text-sm font-semibold text-slate-900">{IMAGE_INFO[kind]}</p>
      <div className="relative flex aspect-square items-center justify-center overflow-hidden rounded-xl bg-slate-50 p-1.5 ring-1 ring-slate-200">
        {image ? (
          <ImagePreview image={image} overlay={image.overlay ? ["Rajesh Sharma", "Policy 874865691  ·  12/10/2026"] : []} className="mb-0 h-full w-full object-contain" />
        ) : (
          <span className="flex flex-col items-center gap-1 text-xs text-slate-400">
            <ImagePlus className="h-6 w-6" /> No image — text only
          </span>
        )}
        {pending && (
          <span className="absolute inset-0 flex items-center justify-center bg-white/60">
            <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
          </span>
        )}
      </div>
      {image && (
        <label className="mt-2 flex cursor-pointer items-center gap-2 text-xs text-slate-600">
          <input
            type="checkbox"
            className="h-4 w-4 accent-indigo-600"
            checked={image.overlay}
            disabled={pending}
            onChange={(e) => run(() => setMessageImageOverlayAction(kind, e.target.checked), "Saved")}
          />
          Write the customer&apos;s name &amp; details on the image
        </label>
      )}
      <div className="mt-2 flex gap-1.5">
        <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
        <Button size="sm" variant="outline" className="flex-1" disabled={pending} onClick={() => input.current?.click()}>
          <ImagePlus /> {image ? "Replace" : "Upload"}
        </Button>
        {image && (
          <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(() => removeMessageImageAction(kind), "Image removed")} aria-label="Remove image">
            <Trash2 />
          </Button>
        )}
      </div>
    </div>
  );
}
