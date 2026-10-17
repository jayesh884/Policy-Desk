"use client";

import * as React from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils/cn";

/*
 * App-styled date and month pickers (replace the browser's native pickers).
 *  - Type the date (DD/MM/YYYY — slashes are added for you) or pick it from the calendar.
 *  - Click the month/year title to jump by month or year (quick for dates of birth).
 *  - Value is ISO: "YYYY-MM-DD" (DatePicker) or "YYYY-MM" (MonthPicker); "" when empty.
 *  - With `name`, a hidden input carries the ISO value so plain <form>/FormData works.
 */

type View = "days" | "months" | "years";

const pad = (n: number) => String(n).padStart(2, "0");
const toIso = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`;
const todayParts = () => {
  const t = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  return { y: Number(t.slice(0, 4)), m: Number(t.slice(5, 7)) - 1, d: Number(t.slice(8, 10)), iso: t };
};
const isValidIso = (iso: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  return y >= 1900 && y <= 2200 && mo >= 1 && mo <= 12 && d >= 1 && d <= new Date(Date.UTC(y, mo, 0)).getUTCDate();
};
const isoToDisplay = (iso: string) => (isValidIso(iso) ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : "");
/** "17102026" / "17/10/2026" typed → "17/10/2026" with slashes as you type. */
function maskDate(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 8);
  return [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4, 8)].filter(Boolean).join("/");
}
function displayToIso(text: string): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text);
  if (!m) return null;
  const iso = `${m[3]}-${m[2]}-${m[1]}`;
  return isValidIso(iso) ? iso : null;
}

function useOutside(ref: React.RefObject<HTMLElement | null>, open: boolean, close: () => void) {
  React.useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent | TouchEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("mousedown", onDown);
    document.addEventListener("touchstart", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("touchstart", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, close, ref]);
}

/** Opens below the field, or above it when there is no room below. */
function usePlacement(anchor: React.RefObject<HTMLElement | null>, open: boolean) {
  const [up, setUp] = React.useState(false);
  React.useLayoutEffect(() => {
    if (!open || !anchor.current) return;
    const r = anchor.current.getBoundingClientRect();
    const below = window.innerHeight - r.bottom;
    setUp(below < 380 && r.top > below);
  }, [open, anchor]);
  return up;
}

interface PanelProps {
  view: View;
  setView: (v: View) => void;
  cursor: { y: number; m: number };
  setCursor: (c: { y: number; m: number }) => void;
  locale: string;
  monthOnly?: boolean;
  selected: { y: number; m: number; d?: number } | null;
  min?: string;
  max?: string;
  onPickDay?: (iso: string) => void;
  onPickMonth?: (y: number, m: number) => void;
  todayLabel: string;
  clearLabel: string;
  onToday: () => void;
  onClear: () => void;
}

function Panel(p: PanelProps) {
  const t = todayParts();
  const monthName = (m: number, style: "long" | "short" = "long") =>
    new Intl.DateTimeFormat(p.locale, { month: style, timeZone: "UTC" }).format(new Date(Date.UTC(2020, m, 1)));
  const weekdays = Array.from({ length: 7 }, (_, i) =>
    new Intl.DateTimeFormat(p.locale, { weekday: "narrow", timeZone: "UTC" }).format(new Date(Date.UTC(2023, 0, 1 + i))),
  );
  const inRange = (iso: string) => (!p.min || iso >= p.min) && (!p.max || iso <= p.max);
  const monthInRange = (y: number, m: number) => {
    const first = toIso(y, m, 1);
    const last = toIso(y, m, new Date(Date.UTC(y, m + 1, 0)).getUTCDate());
    return (!p.max || first <= p.max) && (!p.min || last >= p.min);
  };

  const step = (dir: 1 | -1) => {
    if (p.view === "days") {
      const m = p.cursor.m + dir;
      p.setCursor({ y: p.cursor.y + Math.floor(m / 12), m: ((m % 12) + 12) % 12 });
    } else if (p.view === "months") p.setCursor({ ...p.cursor, y: p.cursor.y + dir });
    else p.setCursor({ ...p.cursor, y: p.cursor.y + dir * 12 });
  };
  const yearStart = p.cursor.y - (((p.cursor.y % 12) + 12) % 12);

  const title =
    p.view === "days" ? `${monthName(p.cursor.m)} ${p.cursor.y}` : p.view === "months" ? String(p.cursor.y) : `${yearStart} – ${yearStart + 11}`;

  return (
    <div className="w-[296px] max-w-[calc(100vw-24px)] select-none rounded-2xl border border-slate-200 bg-white p-3 shadow-[0_18px_50px_-14px_rgb(15_23_42/0.35)]">
      <div className="mb-2 flex items-center justify-between gap-1">
        <button
          type="button"
          onClick={() => p.setView(p.view === "days" ? "months" : p.view === "months" ? "years" : "years")}
          className="rounded-lg px-2 py-1.5 text-sm font-semibold text-slate-900 hover:bg-slate-100"
        >
          {title}
        </button>
        <div className="flex gap-1">
          <button type="button" onClick={() => step(-1)} aria-label="Previous" className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100">
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button type="button" onClick={() => step(1)} aria-label="Next" className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100">
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {p.view === "days" && (
        <>
          <div className="grid grid-cols-7 text-center text-[11px] font-semibold uppercase text-slate-400">
            {weekdays.map((w, i) => (
              <span key={i} className="py-1">
                {w}
              </span>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-0.5">
            {(() => {
              const first = new Date(Date.UTC(p.cursor.y, p.cursor.m, 1)).getUTCDay();
              const days = new Date(Date.UTC(p.cursor.y, p.cursor.m + 1, 0)).getUTCDate();
              const cells: React.ReactNode[] = [];
              for (let i = 0; i < first; i++) cells.push(<span key={`b${i}`} />);
              for (let d = 1; d <= days; d++) {
                const iso = toIso(p.cursor.y, p.cursor.m, d);
                const sel = p.selected && p.selected.y === p.cursor.y && p.selected.m === p.cursor.m && p.selected.d === d;
                const isToday = iso === t.iso;
                const ok = inRange(iso);
                cells.push(
                  <button
                    key={d}
                    type="button"
                    disabled={!ok}
                    onClick={() => p.onPickDay?.(iso)}
                    className={cn(
                      "tabular flex h-9 items-center justify-center rounded-lg text-sm transition-colors",
                      sel ? "bg-indigo-600 font-semibold text-white shadow-sm" : "text-slate-700 hover:bg-indigo-50 hover:text-indigo-700",
                      isToday && !sel && "font-semibold text-indigo-600 ring-1 ring-inset ring-indigo-200",
                      !ok && "cursor-not-allowed opacity-30 hover:bg-transparent",
                    )}
                  >
                    {d}
                  </button>,
                );
              }
              return cells;
            })()}
          </div>
        </>
      )}

      {p.view === "months" && (
        <div className="grid grid-cols-3 gap-1.5 py-1">
          {Array.from({ length: 12 }, (_, m) => {
            const sel = p.selected && p.selected.y === p.cursor.y && p.selected.m === m;
            const ok = monthInRange(p.cursor.y, m);
            return (
              <button
                key={m}
                type="button"
                disabled={!ok}
                onClick={() => {
                  if (p.monthOnly) p.onPickMonth?.(p.cursor.y, m);
                  else {
                    p.setCursor({ y: p.cursor.y, m });
                    p.setView("days");
                  }
                }}
                className={cn(
                  "h-11 rounded-xl text-sm font-medium transition-colors",
                  sel ? "bg-indigo-600 text-white" : "text-slate-700 hover:bg-indigo-50 hover:text-indigo-700",
                  p.cursor.y === t.y && m === t.m && !sel && "ring-1 ring-inset ring-indigo-200",
                  !ok && "cursor-not-allowed opacity-30",
                )}
              >
                {monthName(m, "short")}
              </button>
            );
          })}
        </div>
      )}

      {p.view === "years" && (
        <div className="grid grid-cols-3 gap-1.5 py-1">
          {Array.from({ length: 12 }, (_, i) => yearStart + i).map((y) => {
            const sel = p.selected?.y === y;
            const ok = (!p.min || `${y}-12-31` >= p.min) && (!p.max || `${y}-01-01` <= p.max);
            return (
              <button
                key={y}
                type="button"
                disabled={!ok}
                onClick={() => {
                  p.setCursor({ ...p.cursor, y });
                  p.setView("months");
                }}
                className={cn(
                  "tabular h-11 rounded-xl text-sm font-medium transition-colors",
                  sel ? "bg-indigo-600 text-white" : "text-slate-700 hover:bg-indigo-50 hover:text-indigo-700",
                  y === t.y && !sel && "ring-1 ring-inset ring-indigo-200",
                  !ok && "cursor-not-allowed opacity-30",
                )}
              >
                {y}
              </button>
            );
          })}
        </div>
      )}

      <div className="mt-2 flex items-center justify-between border-t border-slate-100 pt-2">
        <button type="button" onClick={p.onClear} className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-500 hover:bg-slate-100 hover:text-slate-800">
          {p.clearLabel}
        </button>
        <button type="button" onClick={p.onToday} className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-indigo-600 hover:bg-indigo-50">
          {p.todayLabel}
        </button>
      </div>
    </div>
  );
}

const fieldCls =
  "flex h-10 w-full rounded-lg border border-input bg-white py-2 pl-3 pr-10 text-sm text-slate-900 shadow-[0_1px_2px_rgb(15_23_42/0.04)] transition-[border-color,box-shadow] duration-150 placeholder:text-muted-foreground hover:border-slate-300 focus-visible:border-primary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 disabled:cursor-not-allowed disabled:opacity-50 aria-[invalid=true]:border-destructive md:h-9";

export interface DatePickerProps {
  id?: string;
  name?: string;
  value?: string;
  defaultValue?: string;
  onChange?: (iso: string) => void;
  required?: boolean;
  disabled?: boolean;
  min?: string;
  max?: string;
  /** Open the calendar on the year grid (handy for dates of birth). */
  startOnYears?: boolean;
  placeholder?: string;
  locale?: string;
  todayLabel?: string;
  clearLabel?: string;
  className?: string;
  inputClassName?: string;
  ariaLabel?: string;
  icon?: React.ReactNode;
}

export function DatePicker({
  id,
  name,
  value,
  defaultValue = "",
  onChange,
  required,
  disabled,
  min,
  max,
  startOnYears,
  placeholder = "DD/MM/YYYY",
  locale = "en-IN",
  todayLabel = "Today",
  clearLabel = "Clear",
  className,
  inputClassName,
  ariaLabel,
  icon,
}: DatePickerProps) {
  const controlled = value !== undefined;
  const [inner, setInner] = React.useState(defaultValue);
  const iso = controlled ? value! : inner;
  const [text, setText] = React.useState(isoToDisplay(iso));
  const [open, setOpen] = React.useState(false);
  const [view, setView] = React.useState<View>("days");
  const t0 = todayParts();
  const [cursor, setCursor] = React.useState(() => (isValidIso(iso) ? { y: Number(iso.slice(0, 4)), m: Number(iso.slice(5, 7)) - 1 } : { y: t0.y, m: t0.m }));
  const wrap = React.useRef<HTMLDivElement>(null);
  const up = usePlacement(wrap, open);
  useOutside(wrap, open, () => setOpen(false));

  // Keep the text in sync when the value changes from outside.
  // A half-typed date is left alone; a complete one (or a cleared value) follows `iso`.
  React.useEffect(() => {
    if (iso === "") {
      if (displayToIso(text)) setText("");
    } else if (displayToIso(text) !== iso) {
      setText(isoToDisplay(iso));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [iso]);

  const commit = (next: string) => {
    if (!controlled) setInner(next);
    onChange?.(next);
  };
  const openPanel = () => {
    if (disabled) return;
    if (isValidIso(iso)) setCursor({ y: Number(iso.slice(0, 4)), m: Number(iso.slice(5, 7)) - 1 });
    else if (startOnYears) setCursor({ y: t0.y - 30, m: 0 });
    setView(!isValidIso(iso) && startOnYears ? "years" : "days");
    setOpen(true);
  };
  const selected = isValidIso(iso) ? { y: Number(iso.slice(0, 4)), m: Number(iso.slice(5, 7)) - 1, d: Number(iso.slice(8, 10)) } : null;
  const invalid = text !== "" && !displayToIso(text);

  return (
    <div ref={wrap} className={cn("relative", className)}>
      {icon && <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">{icon}</span>}
      <input
        id={id}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        disabled={disabled}
        required={required}
        aria-label={ariaLabel}
        aria-invalid={invalid || undefined}
        placeholder={placeholder}
        value={text}
        onChange={(e) => {
          const masked = maskDate(e.target.value);
          setText(masked);
          const parsed = displayToIso(masked);
          if (parsed && (!min || parsed >= min) && (!max || parsed <= max)) commit(parsed);
          else if (masked === "") commit("");
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" && e.altKey) openPanel();
        }}
        className={cn(fieldCls, icon && "pl-9", inputClassName)}
      />
      {name && <input type="hidden" name={name} value={iso} />}
      <button
        type="button"
        onClick={() => (open ? setOpen(false) : openPanel())}
        disabled={disabled}
        aria-label="Open calendar"
        aria-expanded={open}
        className="absolute right-1 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-indigo-50 hover:text-indigo-600"
      >
        <CalendarDays className="h-4 w-4" />
      </button>
      {open && (
        <div className={cn("absolute left-0 z-[80] animate-in fade-in-0 zoom-in-95", up ? "bottom-full mb-1.5" : "top-full mt-1.5")}>
          <Panel
            view={view}
            setView={setView}
            cursor={cursor}
            setCursor={setCursor}
            locale={locale}
            selected={selected}
            min={min}
            max={max}
            onPickDay={(d) => {
              commit(d);
              setText(isoToDisplay(d));
              setOpen(false);
            }}
            todayLabel={todayLabel}
            clearLabel={clearLabel}
            onToday={() => {
              const t = todayParts().iso;
              if ((min && t < min) || (max && t > max)) {
                setCursor({ y: t0.y, m: t0.m });
                setView("days");
                return;
              }
              commit(t);
              setText(isoToDisplay(t));
              setOpen(false);
            }}
            onClear={() => {
              commit("");
              setText("");
              setOpen(false);
            }}
          />
        </div>
      )}
    </div>
  );
}

export interface MonthPickerProps {
  id?: string;
  name?: string;
  /** "YYYY-MM" or "" */
  value?: string;
  defaultValue?: string;
  onChange?: (ym: string) => void;
  disabled?: boolean;
  placeholder?: string;
  locale?: string;
  className?: string;
  ariaLabel?: string;
}

export function MonthPicker({ id, name, value, defaultValue = "", onChange, disabled, placeholder = "Select month", locale = "en-IN", className, ariaLabel }: MonthPickerProps) {
  const controlled = value !== undefined;
  const [inner, setInner] = React.useState(defaultValue);
  const ym = controlled ? value! : inner;
  const valid = /^\d{4}-\d{2}$/.test(ym);
  const [open, setOpen] = React.useState(false);
  const [view, setView] = React.useState<View>("months");
  const t0 = todayParts();
  const [cursor, setCursor] = React.useState(() => ({ y: valid ? Number(ym.slice(0, 4)) : t0.y, m: 0 }));
  const wrap = React.useRef<HTMLDivElement>(null);
  const up = usePlacement(wrap, open);
  useOutside(wrap, open, () => setOpen(false));
  const commit = (next: string) => {
    if (!controlled) setInner(next);
    onChange?.(next);
  };
  const label = valid
    ? `${new Intl.DateTimeFormat(locale, { month: "long", timeZone: "UTC" }).format(new Date(Date.UTC(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)) - 1, 1)))} ${ym.slice(0, 4)}`
    : "";

  return (
    <div ref={wrap} className={cn("relative", className)}>
      <button
        id={id}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-expanded={open}
        onClick={() => {
          if (!open) {
            setCursor({ y: valid ? Number(ym.slice(0, 4)) : t0.y, m: 0 });
            setView("months");
          }
          setOpen((o) => !o);
        }}
        className={cn(fieldCls, "items-center text-left", !valid && "text-muted-foreground")}
      >
        <span className="truncate">{label || placeholder}</span>
      </button>
      <CalendarDays className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
      {name && <input type="hidden" name={name} value={valid ? ym : ""} />}
      {open && (
        <div className={cn("absolute left-0 z-[80] animate-in fade-in-0 zoom-in-95", up ? "bottom-full mb-1.5" : "top-full mt-1.5")}>
          <Panel
            view={view === "days" ? "months" : view}
            setView={(v) => setView(v === "days" ? "months" : v)}
            cursor={cursor}
            setCursor={setCursor}
            locale={locale}
            monthOnly
            selected={valid ? { y: Number(ym.slice(0, 4)), m: Number(ym.slice(5, 7)) - 1 } : null}
            onPickMonth={(y, m) => {
              commit(`${y}-${pad(m + 1)}`);
              setOpen(false);
            }}
            todayLabel="This month"
            clearLabel="Clear"
            onToday={() => {
              commit(`${t0.y}-${pad(t0.m + 1)}`);
              setOpen(false);
            }}
            onClear={() => {
              commit("");
              setOpen(false);
            }}
          />
        </div>
      )}
    </div>
  );
}
