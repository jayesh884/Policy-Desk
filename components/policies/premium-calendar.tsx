"use client";

import { useState } from "react";
import { CalendarDays, Check, ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils/cn";
import { currentMonthIso, formatMonth } from "@/lib/utils/format";
import { premiumYear, type ScheduleStatus } from "@/lib/utils/premium-schedule";
import { PORTAL_DICT, type Lang } from "@/lib/i18n/portal";

const LOCALE: Record<Lang, string> = { en: "en-IN", hi: "hi-IN", gu: "gu-IN" };

const CELL: Record<ScheduleStatus, string> = {
  paid: "border-emerald-200 bg-emerald-50 text-emerald-800",
  due: "border-rose-300 bg-rose-500 text-white shadow-sm shadow-rose-200",
  upcoming: "border-rose-200 bg-rose-50 text-rose-700",
  unknown: "border-slate-200 bg-slate-50 text-slate-600",
  none: "border-dashed border-slate-200 bg-white text-slate-300",
};

/**
 * Month-by-month premium view of one policy year: paid installments green with a tick,
 * unpaid ones red. Arrows move between policy years.
 */
export function PremiumCalendar({
  fup,
  mode,
  doc,
  ppt,
  noPremiumDue = false,
  lang = "en",
  className,
}: {
  fup: string | null;
  mode: string | null;
  doc: string | null;
  ppt: number | null;
  noPremiumDue?: boolean;
  lang?: Lang;
  className?: string;
}) {
  const t = PORTAL_DICT[lang];
  const [offset, setOffset] = useState(0);
  const year = premiumYear({ fup, mode, doc, ppt, noPremiumDue, today: currentMonthIso(), offset });
  if (!year) return null;

  const monthName = (iso: string, style: "short" | "long" = "short") =>
    new Intl.DateTimeFormat(LOCALE[lang], { month: style, timeZone: "UTC" }).format(new Date(`${iso}T00:00:00Z`));
  const premiumMonths = year.months.filter((m) => m.status !== "none").map((m) => monthName(m.month));
  const statusLabel: Partial<Record<ScheduleStatus, string>> = { paid: t.calPaid, due: t.calDue, upcoming: t.calUpcoming };

  return (
    <div className={cn("space-y-3", className)}>
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <CalendarDays className="h-4 w-4 text-indigo-500" /> {t.calTitle}
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">{mode ? t.modes[mode] ?? mode : "—"}</span>
          </p>
          <p className="mt-0.5 text-xs text-slate-500">{t.calPolicyYear(year.yearNumber, formatMonth(year.start), formatMonth(year.end))}</p>
        </div>
        <div className="flex shrink-0 gap-1">
          <button
            type="button"
            onClick={() => setOffset((o) => o - 1)}
            disabled={!year.hasPrev}
            aria-label={t.calPrev}
            title={t.calPrev}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-30"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setOffset((o) => o + 1)}
            disabled={!year.hasNext}
            aria-label={t.calNext}
            title={t.calNext}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-30"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {year.pptOver ? (
        <p className="rounded-xl bg-emerald-50 px-3 py-2.5 text-sm text-emerald-800">{t.calPptOver}</p>
      ) : (
        <>
          <ol className="grid grid-cols-4 gap-1.5 sm:grid-cols-6">
            {year.months.map((m) => (
              <li
                key={m.month}
                title={m.status === "none" ? t.calNoPremium : `${monthName(m.month, "long")} ${m.month.slice(0, 4)} · ${statusLabel[m.status] ?? ""}`}
                className={cn("relative flex flex-col items-center justify-center rounded-lg border px-1 py-1.5 text-center", CELL[m.status])}
              >
                <span className="text-[13px] font-semibold leading-tight">{monthName(m.month)}</span>
                <span className={cn("tabular text-[10px] leading-tight", m.status === "due" ? "text-rose-100" : "opacity-70")}>{m.month.slice(0, 4)}</span>
                {m.status === "paid" && (
                  <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-emerald-500 text-white ring-2 ring-white">
                    <Check className="h-2.5 w-2.5" strokeWidth={3} />
                  </span>
                )}
              </li>
            ))}
          </ol>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500">
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" /> {t.calPaid}
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-rose-500" /> {t.calDue}
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm border border-rose-200 bg-rose-50" /> {t.calUpcoming}
            </span>
            <span className="min-w-0">{t.calPremiumMonths(premiumMonths.join(", "))}</span>
          </div>
        </>
      )}
    </div>
  );
}
