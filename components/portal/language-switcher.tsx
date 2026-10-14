"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Languages } from "lucide-react";
import { LANG_COOKIE, LANGS, type Lang } from "@/lib/i18n/portal";

/** English / हिन्दी / ગુજરાતી switch; remembered for a year in a cookie. */
export function LanguageSwitcher({ lang, label }: { lang: Lang; label: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <label className="relative inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white pl-2.5 pr-1 text-sm font-semibold text-slate-700 shadow-sm">
      <Languages className={`h-4 w-4 ${pending ? "animate-pulse text-indigo-500" : "text-slate-500"}`} aria-hidden />
      <span className="sr-only">{label}</span>
      <select
        value={lang}
        onChange={(e) => {
          document.cookie = `${LANG_COOKIE}=${e.target.value}; path=/; max-age=31536000; samesite=lax`;
          start(() => router.refresh());
        }}
        className="h-8 cursor-pointer appearance-none rounded-md bg-transparent pr-1 text-sm font-semibold outline-none"
        aria-label={label}
      >
        {LANGS.map((l) => (
          <option key={l.code} value={l.code}>
            {l.label}
          </option>
        ))}
      </select>
    </label>
  );
}
