"use client";

import { useSafeTransition } from "@/lib/hooks/use-safe-transition";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Home, Loader2, Mail, Pencil, Phone, X } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils/cn";
import { PORTAL_DICT, type Lang } from "@/lib/i18n/portal";
import { updateContactAction } from "@/app/portal/actions";

/** Customer's own mobile + email: shown in red when missing, editable inline. */
export function ContactCard({
  lang,
  mobile: mobileProp,
  email: emailProp,
  address: addressProp,
}: {
  lang: Lang;
  mobile: string | null;
  email: string | null;
  address: string | null;
}) {
  const t = PORTAL_DICT[lang];
  const router = useRouter();
  // Saved values show immediately; server data takes over again after the refresh.
  const [saved, setSaved] = useState({ mobile: mobileProp, email: emailProp, address: addressProp });
  useEffect(() => setSaved({ mobile: mobileProp, email: emailProp, address: addressProp }), [mobileProp, emailProp, addressProp]);
  const { mobile, email, address } = saved;
  const missing = !mobile || !email;
  const [editing, setEditing] = useState(false);
  const [m, setM] = useState(mobile ?? "");
  const [e, setE] = useState(email ?? "");
  const [ad, setAd] = useState(address ?? "");
  const [saving, start] = useSafeTransition();

  const save = (ev: React.FormEvent) => {
    ev.preventDefault();
    start(async () => {
      const res = await updateContactAction({ mobile: m, email: e, address: ad });
      if (!res.ok) {
        toast.error(t[res.error]);
        return;
      }
      toast.success(t.contactSaved);
      setSaved({ mobile: res.mobile, email: res.email, address: res.address });
      setEditing(false);
      router.refresh();
    });
  };

  const row = (icon: React.ReactNode, label: string, value: string | null) => (
    <div className={cn("flex min-w-0 items-center gap-3 rounded-xl px-3 py-2.5 ring-1", value ? "bg-white ring-slate-200/80" : "bg-rose-50 ring-rose-200")}>
      <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-lg", value ? "bg-indigo-50 text-indigo-600" : "bg-rose-100 text-rose-600")}>
        {icon}
      </span>
      <span className="min-w-0">
        <span className="block text-[11px] font-medium uppercase tracking-wide text-slate-500">{label}</span>
        <span className={cn("block truncate text-sm font-semibold", value ? "text-slate-900" : "text-rose-700")}>{value ?? t.notAdded}</span>
      </span>
    </div>
  );

  return (
    <section
      className={cn(
        "mb-5 rounded-2xl border bg-white p-4 shadow-[0_10px_30px_-18px_rgb(0_0_0/0.25)] sm:p-5",
        missing && !editing ? "border-rose-200" : "border-slate-200/80",
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="min-w-0 text-base font-semibold text-slate-900">{t.contactTitle}</h2>
        {!editing && (
          <button
            type="button"
            onClick={() => setEditing(true)}
            className={cn(
              "inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-sm font-semibold transition-colors",
              missing ? "bg-rose-600 text-white hover:bg-rose-700" : "border border-slate-200 text-slate-700 hover:border-indigo-200 hover:text-indigo-700",
            )}
          >
            <Pencil className="h-4 w-4" /> {missing ? t.contactAdd : t.contactEdit}
          </button>
        )}
      </div>

      {missing && !editing && (
        <p className="mt-3 flex items-start gap-2 rounded-xl bg-rose-50 px-3 py-2.5 text-sm font-medium text-rose-700 ring-1 ring-rose-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {t.contactMissing}
        </p>
      )}

      {editing ? (
        <form onSubmit={save} className="mt-3 space-y-3" noValidate>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-xs font-medium text-slate-600">
              {t.mobile}
              <input
                value={m}
                onChange={(ev) => setM(ev.target.value)}
                inputMode="numeric"
                autoComplete="tel"
                maxLength={14}
                placeholder="10-digit mobile"
                className="mt-1 block h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-[15px] text-slate-900 outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100"
              />
            </label>
            <label className="block text-xs font-medium text-slate-600">
              {t.emailLabel}
              <input
                value={e}
                onChange={(ev) => setE(ev.target.value)}
                type="email"
                autoComplete="email"
                maxLength={254}
                placeholder="name@example.com"
                className="mt-1 block h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-[15px] text-slate-900 outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100"
              />
            </label>
          </div>
          <label className="block text-xs font-medium text-slate-600">
            {t.addressLabel}
            <textarea
              value={ad}
              onChange={(ev) => setAd(ev.target.value)}
              rows={2}
              maxLength={500}
              autoComplete="street-address"
              className="mt-1 block w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-[15px] text-slate-900 outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100"
            />
          </label>
          <p className="text-xs text-slate-500">{t.contactHelp}</p>
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />} {t.contactSave}
            </button>
            <button
              type="button"
              onClick={() => {
                setEditing(false);
                setM(mobile ?? "");
                setE(email ?? "");
                setAd(address ?? "");
              }}
              className="inline-flex h-10 items-center gap-1 rounded-xl px-3 text-sm font-semibold text-slate-600 hover:bg-slate-100"
            >
              <X className="h-4 w-4" /> {t.cancel}
            </button>
          </div>
        </form>
      ) : (
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {row(<Phone className="h-4 w-4" />, t.mobile, mobile)}
          {row(<Mail className="h-4 w-4" />, t.emailLabel, email)}
          {address && (
            <div className="flex min-w-0 items-start gap-3 rounded-xl bg-white px-3 py-2.5 ring-1 ring-slate-200/80 sm:col-span-2">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                <Home className="h-4 w-4" />
              </span>
              <span className="min-w-0">
                <span className="block text-[11px] font-medium uppercase tracking-wide text-slate-500">{t.addressLabel}</span>
                <span className="block break-words text-sm font-semibold text-slate-900">{address}</span>
              </span>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
