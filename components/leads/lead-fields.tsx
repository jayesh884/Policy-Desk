"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, Check, Eraser, ImagePlus, Loader2, PenLine, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ChoiceSelect } from "./choice-select";
import { DatePicker } from "@/components/ui/date-picker";
import { cn } from "@/lib/utils/cn";
import { formatError, isField, isHeading, isRepeat, visibleItems, NO, YES, type Ctx, type Field, type Item, type Repeater, type Values } from "@/lib/leads/schema";
import { uploadLeadFileAction } from "@/app/(admin)/leads/actions";

/* Shared look: 48px tall controls on phones (touch), 44px from md. */
const control =
  "block h-12 w-full rounded-lg border border-input bg-white px-3.5 text-base shadow-[0_1px_1px_rgb(0_0_0/0.03)] transition-[border-color,box-shadow] placeholder:text-neutral-400 hover:border-neutral-300 focus-visible:border-neutral-900 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-neutral-900/10 md:h-11 md:text-sm";

/** Keyboard + cleaning per field type. */
const INPUT: Partial<Record<Field["type"], { mode: React.HTMLAttributes<HTMLInputElement>["inputMode"]; clean: (s: string) => string; max?: number; type?: string }>> = {
  text: { mode: "text", clean: (s) => s },
  upper: { mode: "text", clean: (s) => s.toUpperCase() },
  number: { mode: "numeric", clean: (s) => s.replace(/\D/g, ""), max: 6 },
  decimal: { mode: "decimal", clean: (s) => s.replace(/[^\d.]/g, "").replace(/(\..*)\./g, "$1"), max: 7 },
  amount: { mode: "numeric", clean: (s) => s.replace(/\D/g, ""), max: 12 },
  phone: { mode: "tel", clean: (s) => s.replace(/\D/g, "").replace(/^91(?=\d{10}$)/, ""), max: 10, type: "tel" },
  pin: { mode: "numeric", clean: (s) => s.replace(/\D/g, ""), max: 6 },
  aadhaar4: { mode: "numeric", clean: (s) => s.replace(/\D/g, ""), max: 4 },
  account: { mode: "numeric", clean: (s) => s.replace(/\D/g, ""), max: 18 },
  pan: { mode: "text", clean: (s) => s.toUpperCase().replace(/[^A-Z0-9]/g, ""), max: 10 },
  ifsc: { mode: "text", clean: (s) => s.toUpperCase().replace(/[^A-Z0-9]/g, ""), max: 11 },
  email: { mode: "email", clean: (s) => s.trim().toLowerCase(), type: "email" },
};

const fid = (path: string) => `f-${path.replace(/[^a-zA-Z0-9]/g, "-")}`;

export function FieldLabel({ f, htmlFor, id }: { f: Field; htmlFor?: string; id?: string }) {
  return (
    <label id={id} htmlFor={htmlFor} className="mb-1.5 block text-[13px] font-medium leading-snug text-neutral-800">
      {f.label}
      {(f.required || f.type === "yesno") && <span className="ml-0.5 text-rose-600">*</span>}
    </label>
  );
}

/* ───────────────────────────── One field ───────────────────────────── */
export function FieldInput({
  f,
  v,
  ctx,
  path,
  leadId,
  set,
  setMany,
}: {
  f: Field;
  v: Values;
  ctx: Ctx;
  path: string;
  leadId: string;
  set: (key: string, value: unknown) => void;
  setMany: (patch: Values) => void;
}) {
  const id = fid(path);
  const value = v[f.key];

  if (f.computed) {
    const text = f.computed(v, ctx);
    return (
      <div>
        <FieldLabel f={f} />
        <div className="flex h-12 items-center rounded-lg border border-dashed border-neutral-200 bg-neutral-50 px-3.5 text-base font-medium text-neutral-800 md:h-11 md:text-sm">
          {text || <span className="font-normal text-neutral-400">Fills in automatically</span>}
        </div>
      </div>
    );
  }

  switch (f.type) {
    case "yesno":
      return (
        <div role="radiogroup" aria-labelledby={`${id}-l`}>
          <p id={`${id}-l`} className="mb-1.5 text-[13px] font-medium leading-snug text-neutral-800">
            {f.label}
            <span className="ml-0.5 text-rose-600">*</span>
          </p>
          <div className="grid grid-cols-2 gap-2">
            {[YES, NO].map((o) => {
              const on = value === o;
              return (
                <button
                  key={o}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => set(f.key, on ? undefined : o)}
                  className={cn(
                    "flex h-12 items-center justify-center gap-2 rounded-lg border text-base font-medium transition-colors md:h-11 md:text-sm",
                    on
                      ? o === YES
                        ? "border-emerald-600 bg-emerald-600 text-white"
                        : "border-neutral-900 bg-neutral-900 text-white"
                      : "border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50",
                  )}
                >
                  {on && <Check className="h-4 w-4" />} {o}
                </button>
              );
            })}
          </div>
          {f.hint && <p className="mt-1.5 text-xs text-neutral-500">{f.hint}</p>}
        </div>
      );
    case "select":
      return (
        <div>
          <FieldLabel f={f} htmlFor={id} id={`${id}-label`} />
          <ChoiceSelect id={id} label={f.label} value={value as string | undefined} options={f.options!} onChange={(o) => set(f.key, o)} />
          {f.other && value === "Other" && (
            <input
              aria-label={`${f.label} (other)`}
              className={cn(control, "mt-2")}
              placeholder="Please specify"
              value={(v[`${f.key}Other`] as string) ?? ""}
              onChange={(e) => set(`${f.key}Other`, e.target.value)}
            />
          )}
          {f.hint && <p className="mt-1.5 text-xs text-neutral-500">{f.hint}</p>}
        </div>
      );
    case "multi": {
      const list: string[] = Array.isArray(value) ? value : [];
      const flip = (o: string) => {
        if (o === "None") return set(f.key, list.includes("None") ? [] : ["None"]);
        const next = list.filter((x) => x !== "None");
        set(f.key, next.includes(o) ? next.filter((x) => x !== o) : [...next, o]);
      };
      return (
        <div role="group" aria-label={f.label}>
          <FieldLabel f={f} />
          <div className="flex flex-wrap gap-2">
            {f.options!.map((o) => {
              const on = list.includes(o);
              return (
                <button
                  key={o}
                  type="button"
                  role="checkbox"
                  aria-checked={on}
                  onClick={() => flip(o)}
                  className={cn(
                    "inline-flex min-h-11 items-center gap-1.5 rounded-full border px-4 text-sm font-medium transition-colors",
                    on ? "border-blue-600 bg-blue-600 text-white" : "border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50",
                  )}
                >
                  {on && <Check className="h-4 w-4" />} {o}
                </button>
              );
            })}
          </div>
        </div>
      );
    }
    case "check":
      return (
        <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border border-neutral-200 bg-white px-3.5 text-[15px] font-medium text-neutral-800 md:text-sm">
          <input type="checkbox" className="h-5 w-5 accent-neutral-900" checked={!!value} onChange={(e) => set(f.key, e.target.checked)} />
          {f.label}
        </label>
      );
    case "date":
      return (
        <div>
          <FieldLabel f={f} htmlFor={id} />
          <DatePicker
            id={id}
            value={(value as string) ?? ""}
            onChange={(iso) => set(f.key, iso || undefined)}
            startOnYears={f.key.toLowerCase().includes("dob")}
            inputClassName="h-12 text-base md:h-11 md:text-sm"
          />
        </div>
      );
    case "textarea":
      return (
        <div>
          <FieldLabel f={f} htmlFor={id} />
          <textarea
            id={id}
            rows={3}
            className={cn(control, "h-auto min-h-[88px] py-2.5")}
            value={(value as string) ?? ""}
            placeholder={f.placeholder}
            onChange={(e) => set(f.key, e.target.value)}
          />
        </div>
      );
    case "photo":
      return <PhotoField f={f} value={value as { path?: string } | undefined} leadId={leadId} onChange={(p) => set(f.key, p)} />;
    case "signature":
      return <SignatureField f={f} value={value as { path?: string } | undefined} leadId={leadId} onChange={(p) => set(f.key, p)} />;
    default: {
      const spec = INPUT[f.type] ?? INPUT.text!;
      const err = formatError(f, value);
      return (
        <div>
          <FieldLabel f={f} htmlFor={id} />
          <div className="relative">
            {f.type === "amount" && <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400">₹</span>}
            <input
              id={id}
              type={spec.type ?? "text"}
              inputMode={spec.mode}
              autoComplete="off"
              autoCapitalize={f.type === "upper" || f.type === "pan" || f.type === "ifsc" ? "characters" : undefined}
              maxLength={spec.max}
              placeholder={f.placeholder}
              aria-invalid={!!err}
              className={cn(control, f.type === "amount" && "pl-8", f.type === "upper" && "uppercase", err && "border-rose-400")}
              value={(value as string) ?? ""}
              onChange={(e) => set(f.key, spec.clean(e.target.value))}
            />
          </div>
          {err ? <p className="mt-1.5 text-xs text-rose-600">{err}</p> : f.hint && <p className="mt-1.5 text-xs text-neutral-500">{f.hint}</p>}
          {f.type === "ifsc" && <IfscLookup code={(value as string) ?? ""} v={v} setMany={setMany} />}
          {f.type === "amount" && value && Number(value) >= 1000 && (
            <p className="mt-1 text-xs text-neutral-500">₹{Number(value).toLocaleString("en-IN")}</p>
          )}
        </div>
      );
    }
  }
}

/** Fills bank name and branch from the IFSC (public Razorpay IFSC directory); never overwrites typed values. */
function IfscLookup({ code, v, setMany }: { code: string; v: Values; setMany: (patch: Values) => void }) {
  const [state, setState] = useState<"idle" | "busy" | "ok" | "fail">("idle");
  const last = useRef("");
  useEffect(() => {
    if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(code) || last.current === code) return;
    last.current = code;
    setState("busy");
    fetch(`https://ifsc.razorpay.com/${code}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((j: { BANK?: string; BRANCH?: string; ADDRESS?: string }) => {
        const patch: Values = {};
        if (!v.bankName && j.BANK) patch.bankName = j.BANK.toUpperCase();
        if (!v.branch && (j.BRANCH || j.ADDRESS)) patch.branch = [j.BRANCH, j.ADDRESS].filter(Boolean).join(", ").toUpperCase();
        if (Object.keys(patch).length) setMany(patch);
        setState("ok");
      })
      .catch(() => setState("fail"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code]);
  if (state === "busy") return <p className="mt-1 flex items-center gap-1 text-xs text-neutral-500"><Loader2 className="h-3 w-3 animate-spin" /> Looking up bank…</p>;
  if (state === "ok") return <p className="mt-1 text-xs text-emerald-700">Bank found — check the name and branch below.</p>;
  if (state === "fail") return <p className="mt-1 text-xs text-amber-700">Could not look up this IFSC; enter the bank name yourself.</p>;
  return null;
}

/* ───────────────────────────── Photos & signature ───────────────────────────── */
export const fileUrl = (leadId: string, path: string) => `/leads/${leadId}/file?p=${encodeURIComponent(path)}`;

/** Resizes a photo in the browser (max 1280px, JPEG) so uploads stay small on mobile data. */
async function shrink(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file).catch(() => null);
  if (!bmp) return file;
  const scale = Math.min(1, 1280 / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  return new Promise((res) => canvas.toBlob((b) => res(b ?? file), "image/jpeg", 0.75));
}

async function upload(leadId: string, blob: Blob, name: string): Promise<string | null> {
  const fd = new FormData();
  fd.append("file", new File([blob], name, { type: blob.type || "image/jpeg" }));
  const res = await uploadLeadFileAction(leadId, fd);
  if (!res.ok) {
    toast.error(res.error);
    return null;
  }
  return res.data!.path;
}

function PhotoField({ f, value, leadId, onChange }: { f: Field; value?: { path?: string }; leadId: string; onChange: (v: { path: string } | undefined) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const pick = async (file?: File) => {
    if (!file) return;
    setBusy(true);
    try {
      const path = await upload(leadId, await shrink(file), file.name);
      if (path) onChange({ path });
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };
  return (
    <div>
      <FieldLabel f={f} />
      <input ref={input} type="file" accept="image/*" className="sr-only" aria-label={f.label} onChange={(e) => pick(e.target.files?.[0])} />
      {value?.path ? (
        <div className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={fileUrl(leadId, value.path)} alt={f.label} className="h-24 w-24 rounded-lg border border-neutral-200 object-cover" />
          <div className="flex flex-col gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => input.current?.click()} disabled={busy}>
              {busy ? <Loader2 className="animate-spin" /> : <Camera />} Replace
            </Button>
            <Button type="button" variant="ghost" size="sm" className="text-rose-600 hover:text-rose-700" onClick={() => onChange(undefined)}>
              <Trash2 /> Remove
            </Button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => input.current?.click()}
          disabled={busy}
          className="flex h-24 w-full flex-col items-center justify-center gap-1.5 rounded-lg border-2 border-dashed border-neutral-200 bg-neutral-50 text-sm font-medium text-neutral-600 transition-colors hover:border-blue-300 hover:bg-blue-50/50 hover:text-blue-700"
        >
          {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <ImagePlus className="h-5 w-5" />}
          {busy ? "Uploading…" : "Take photo or choose from gallery"}
        </button>
      )}
    </div>
  );
}

function SignatureField({ f, value, leadId, onChange }: { f: Field; value?: { path?: string }; leadId: string; onChange: (v: { path: string } | undefined) => void }) {
  const [mode, setMode] = useState<"view" | "draw">(value?.path ? "view" : "draw");
  const canvas = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const dirty = useRef(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (mode !== "draw" || !canvas.current) return;
    const c = canvas.current;
    const ratio = window.devicePixelRatio || 1;
    c.width = c.offsetWidth * ratio;
    c.height = c.offsetHeight * ratio;
    const g = c.getContext("2d")!;
    g.scale(ratio, ratio);
    g.lineWidth = 2.2;
    g.lineCap = "round";
    g.lineJoin = "round";
    g.strokeStyle = "#0a0a0a";
    dirty.current = false;
  }, [mode]);

  const pos = (e: React.PointerEvent) => {
    const r = canvas.current!.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top] as const;
  };
  const clear = () => {
    const c = canvas.current!;
    c.getContext("2d")!.clearRect(0, 0, c.width, c.height);
    dirty.current = false;
  };
  const save = async () => {
    if (!dirty.current) return void toast.error("Sign in the box first");
    setBusy(true);
    const blob = await new Promise<Blob | null>((res) => canvas.current!.toBlob(res, "image/png"));
    const path = blob ? await upload(leadId, blob, "signature.png") : null;
    setBusy(false);
    if (path) {
      onChange({ path });
      setMode("view");
    }
  };

  return (
    <div>
      <FieldLabel f={f} />
      {mode === "view" && value?.path ? (
        <div className="flex flex-wrap items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={fileUrl(leadId, value.path)} alt="Signature" className="h-24 max-w-full rounded-lg border border-neutral-200 bg-white object-contain p-1" />
          <Button type="button" variant="outline" size="sm" onClick={() => setMode("draw")}>
            <PenLine /> Sign again
          </Button>
          <Button type="button" variant="ghost" size="sm" className="text-rose-600 hover:text-rose-700" onClick={() => { onChange(undefined); setMode("draw"); }}>
            <X /> Remove
          </Button>
        </div>
      ) : (
        <div>
          <canvas
            ref={canvas}
            aria-label="Signature pad: sign with your finger"
            className="h-40 w-full touch-none rounded-lg border-2 border-dashed border-neutral-300 bg-white sm:h-48"
            onPointerDown={(e) => {
              drawing.current = true;
              canvas.current!.setPointerCapture(e.pointerId);
              const g = canvas.current!.getContext("2d")!;
              const [x, y] = pos(e);
              g.beginPath();
              g.moveTo(x, y);
            }}
            onPointerMove={(e) => {
              if (!drawing.current) return;
              const g = canvas.current!.getContext("2d")!;
              const [x, y] = pos(e);
              g.lineTo(x, y);
              g.stroke();
              dirty.current = true;
            }}
            onPointerUp={() => (drawing.current = false)}
            onPointerCancel={() => (drawing.current = false)}
          />
          <div className="mt-2 flex flex-wrap gap-2">
            <Button type="button" size="sm" onClick={save} disabled={busy}>
              {busy ? <Loader2 className="animate-spin" /> : <Check />} Save signature
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={clear}>
              <Eraser /> Clear
            </Button>
            {value?.path && (
              <Button type="button" variant="ghost" size="sm" onClick={() => setMode("view")}>
                Cancel
              </Button>
            )}
          </div>
          <p className="mt-1.5 text-xs text-neutral-500">Sign with a finger inside the box, or upload a photo of the signature below.</p>
          <div className="mt-2">
            <PhotoField f={{ ...f, label: "Signature photo (optional)", required: false }} value={undefined} leadId={leadId} onChange={(p) => { onChange(p); if (p) setMode("view"); }} />
          </div>
        </div>
      )}
    </div>
  );
}

/* ───────────────────────────── Items & repeaters ───────────────────────────── */
export function Items({
  items,
  v,
  ctx,
  path,
  leadId,
  onChange,
}: {
  items: Item[];
  v: Values;
  ctx: Ctx;
  path: string;
  leadId: string;
  onChange: (next: Values) => void;
}) {
  const set = (key: string, value: unknown) => onChange({ ...v, [key]: value });
  const setMany = (patch: Values) => onChange({ ...v, ...patch });
  return (
    <div className="grid grid-cols-1 gap-x-4 gap-y-5 sm:grid-cols-2">
      {visibleItems(items, v, ctx).map((i, n) => {
        if (isHeading(i))
          return (
            <h3 key={`h-${n}`} className="border-b border-neutral-100 pb-1.5 pt-2 text-sm font-semibold text-neutral-900 sm:col-span-2">
              {i.heading}
            </h3>
          );
        if (isRepeat(i))
          return (
            <div key={i.repeat.key} className="sm:col-span-2">
              <RepeaterField r={i.repeat} rows={(v[i.repeat.key] as Values[]) ?? []} ctx={ctx} path={`${path}.${i.repeat.key}`} leadId={leadId} onChange={(rows) => set(i.repeat.key, rows)} />
            </div>
          );
        if (!isField(i)) return null;
        const wide = i.wide || i.type === "photo" || i.type === "signature" || i.type === "multi" || i.type === "textarea";
        return (
          <div key={`${i.key}-${n}`} className={cn(wide && "sm:col-span-2")}>
            <FieldInput f={i} v={v} ctx={ctx} path={`${path}.${i.key}`} leadId={leadId} set={set} setMany={setMany} />
          </div>
        );
      })}
    </div>
  );
}

function RepeaterField({ r, rows, ctx, path, leadId, onChange }: { r: Repeater; rows: Values[]; ctx: Ctx; path: string; leadId: string; onChange: (rows: Values[]) => void }) {
  return (
    <div className="space-y-3">
      <p className="text-sm font-semibold text-neutral-900">{r.label}</p>
      {rows.map((row, n) => (
        <div key={n} className="rounded-xl border border-neutral-200 bg-neutral-50/60 p-3 sm:p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 text-sm font-semibold text-neutral-800">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-blue-600 text-xs text-white">{n + 1}</span>
              {String(row.relation ?? row.name ?? "") || `${r.label.replace(/s$/, "")} ${n + 1}`}
            </span>
            <Button type="button" variant="ghost" size="sm" className="text-rose-600 hover:text-rose-700" onClick={() => onChange(rows.filter((_, i) => i !== n))} aria-label={`Remove ${r.label} ${n + 1}`}>
              <Trash2 /> Remove
            </Button>
          </div>
          <Items items={r.fields} v={row} ctx={ctx} path={`${path}.${n}`} leadId={leadId} onChange={(next) => onChange(rows.map((x, i) => (i === n ? next : x)))} />
        </div>
      ))}
      <Button type="button" variant="outline" className="h-12 w-full border-dashed md:h-11" onClick={() => onChange([...rows, {}])}>
        <Plus /> {r.addLabel}
      </Button>
    </div>
  );
}
