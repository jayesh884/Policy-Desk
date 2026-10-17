"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Languages } from "lucide-react";
import { Select } from "@/components/ui/select";
import { LANG_COOKIE, LANGS, type Lang } from "@/lib/i18n/portal";

/** English / हिन्दी / ગુજરાતી switch; remembered for a year in a cookie. */
export function LanguageSwitcher({ lang, label }: { lang: Lang; label: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <div className="relative">
      <Languages
        className={`pointer-events-none absolute left-2.5 top-1/2 z-10 h-4 w-4 -translate-y-1/2 ${pending ? "animate-pulse text-indigo-500" : "text-slate-500"}`}
        aria-hidden
      />
      <Select
        value={lang}
        onValueChange={(v) => {
          document.cookie = `${LANG_COOKIE}=${v}; path=/; max-age=31536000; samesite=lax`;
          start(() => router.refresh());
        }}
        options={LANGS.map((l) => ({ value: l.code, label: l.label }))}
        ariaLabel={label}
        className="h-9 w-auto gap-1.5 pl-8 pr-2 font-semibold text-slate-700 shadow-sm md:h-9"
        contentClassName="min-w-[150px]"
      />
    </div>
  );
}