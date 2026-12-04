"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

/** Props recharts passes to a custom tooltip content renderer. */
type TipItem = { value?: number | string; name?: string | number; payload?: Record<string, unknown> & { fill?: string } };
type TipProps = { active?: boolean; payload?: readonly TipItem[]; label?: string | number };

/* Dashboard accents: blue → teal → amber → rose → emerald → orange → pink. */
const PALETTE = ["#3b82f6", "#14b8a6", "#f59e0b", "#f43f5e", "#10b981", "#f97316", "#ec4899"];
const AXIS = { fontSize: 11.5, fill: "#a3a3a3" };
const GRID = "#efefef";

function monthLabel(ym: string) {
  const [y, m] = ym.split("-");
  return new Date(Number(y), Number(m) - 1, 1).toLocaleString("en-IN", { month: "short" }) + ` '${y.slice(2)}`;
}

function compactINR(v: number) {
  if (v >= 1e7) return `₹${(v / 1e7).toFixed(1)}Cr`;
  if (v >= 1e5) return `₹${(v / 1e5).toFixed(1)}L`;
  if (v >= 1e3) return `₹${Math.round(v / 1e3)}k`;
  return `₹${v}`;
}

/** Shared floating tooltip card. */
function ChartTooltip({
  active,
  payload,
  label,
  title,
  rows,
  hint,
}: TipProps & {
  title: (label: string) => string;
  rows: (p: readonly TipItem[]) => { color: string; name: string; value: string }[];
  hint?: string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="min-w-[150px] rounded-xl border border-slate-200/80 bg-white/95 px-3.5 py-2.5 text-[12.5px] shadow-[0_12px_32px_-8px_rgb(0_0_0/0.22)] backdrop-blur">
      <p className="mb-1.5 font-semibold text-slate-900">{title(String(label ?? ""))}</p>
      {rows(payload).map((r) => (
        <div key={r.name} className="flex items-center gap-2 text-slate-600">
          <span className="h-2 w-2 rounded-full" style={{ background: r.color }} />
          <span className="flex-1">{r.name}</span>
          <span className="tabular font-semibold text-slate-900">{r.value}</span>
        </div>
      ))}
      {hint && <p className="mt-1.5 border-t border-slate-100 pt-1.5 text-[11px] text-slate-400">{hint}</p>}
    </div>
  );
}

function Empty({ text }: { text: string }) {
  return (
    <div className="flex h-56 items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50 text-sm text-slate-400 sm:h-64">
      {text}
    </div>
  );
}

/* ───────────────────────── F.U.P. by month (bars) ───────────────────────── */
export function FupByMonthChart({ data, currentMonth }: { data: { month: string; count: number }[]; currentMonth: string }) {
  const router = useRouter();
  if (!data.length) return <Empty text="No F.U.P. data yet" />;
  // Click a bar: Upcoming Dues for that F.U.P. month (same policies as the bar).
  const open = (month?: string) => month && router.push(`/dues?month=${month}`);
  const kind = (m: string) => (m < currentMonth ? "overdue" : m === currentMonth ? "current" : "upcoming");
  return (
    <div className="h-56 w-full min-w-0 sm:h-64 xl:h-[340px]">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 10, right: 4, left: -20, bottom: 0 }} barCategoryGap="22%">
          <defs>
            <linearGradient id="g-overdue" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#f43f5e" />
              <stop offset="100%" stopColor="#fb7185" stopOpacity={0.7} />
            </linearGradient>
            <linearGradient id="g-current" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#f59e0b" />
              <stop offset="100%" stopColor="#fbbf24" stopOpacity={0.7} />
            </linearGradient>
            <linearGradient id="g-upcoming" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#3b82f6" />
              <stop offset="100%" stopColor="#60a5fa" stopOpacity={0.7} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke={GRID} strokeDasharray="4 4" />
          <XAxis dataKey="month" tickFormatter={monthLabel} tick={AXIS} axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={6} dy={6} />
          <YAxis allowDecimals={false} tick={AXIS} axisLine={false} tickLine={false} width={44} />
          <Tooltip
            cursor={{ fill: "#f5f5f5", radius: 6 }}
            content={(p) => (
              <ChartTooltip
                {...(p as unknown as TipProps)}
                title={(l) => `F.U.P. ${monthLabel(l)}`}
                rows={(pl) => [
                  {
                    color: { overdue: "#f43f5e", current: "#f59e0b", upcoming: "#3b82f6" }[kind(String(pl[0].payload?.month))],
                    name: { overdue: "Overdue", current: "Due this month", upcoming: "Upcoming" }[kind(String(pl[0].payload?.month))],
                    value: `${pl[0].value} policies`,
                  },
                ]}
                hint="Click to open the list"
              />
            )}
          />
          <Bar
            dataKey="count"
            radius={[8, 8, 3, 3]}
            maxBarSize={42}
            animationDuration={500}
            onClick={(entry) => open((entry as unknown as { payload?: { month?: string } }).payload?.month)}
          >
            {data.map((d) => (
              <Cell key={d.month} fill={`url(#g-${kind(d.month)})`} style={{ cursor: "pointer" }} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/* ───────────────────────── Payment modes (donut) ───────────────────────── */
/** Policy Master link for one payment mode ("Unknown" / "Not set" = no mode). */
function modeHref(mode: string, extra: string) {
  const m = mode === "Unknown" || mode === "Not set" ? "none" : mode;
  return `/policies?mode=${encodeURIComponent(m)}${extra}`;
}

export function ModeChart({ data, extraQuery = "" }: { data: { mode: string; count: number }[]; /** e.g. "&date=doc&from=…&to=…" in period view */ extraQuery?: string }) {
  const router = useRouter();
  // Hover/tap highlights a slice and shows its numbers in the centre (no floating tooltip
  // covering the label or the legend).
  const [active, setActive] = useState<number | null>(null);
  if (!data.length) return <Empty text="No policies yet" />;
  const total = data.reduce((a, d) => a + d.count, 0);
  const sel = active !== null ? data[active] : null;
  const pctOf = (n: number) => Math.round((n / total) * 100);

  return (
    <div className="flex min-w-0 flex-col items-center gap-5 sm:flex-row sm:items-center xl:flex-col">
      <div className="relative h-48 w-48 shrink-0" onMouseLeave={() => setActive(null)}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              dataKey="count"
              nameKey="mode"
              innerRadius="70%"
              outerRadius="100%"
              paddingAngle={3}
              cornerRadius={6}
              stroke="none"
              animationDuration={500}
              onMouseEnter={(_, i) => setActive(i)}
              onClick={(_, i) => router.push(modeHref(data[i].mode, extraQuery))}
            >
              {data.map((d, i) => (
                <Cell
                  key={d.mode}
                  fill={PALETTE[i % PALETTE.length]}
                  opacity={active === null || active === i ? 1 : 0.28}
                  style={{ transition: "opacity 150ms", cursor: "pointer", outline: "none" }}
                />
              ))}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
          {sel ? (
            <>
              <span className="tabular text-2xl font-semibold leading-none text-slate-900">{sel.count}</span>
              <span className="mt-1 text-[12px] font-semibold" style={{ color: PALETTE[active! % PALETTE.length] }}>
                {sel.mode}
              </span>
              <span className="text-[11px] text-slate-500">{pctOf(sel.count)}% of policies</span>
            </>
          ) : (
            <>
              <span className="tabular text-2xl font-semibold leading-none text-slate-900">{total}</span>
              <span className="mt-1 text-[11px] font-medium text-slate-500">policies</span>
            </>
          )}
        </div>
      </div>
      <ul className="w-full min-w-0 space-y-1" onMouseLeave={() => setActive(null)}>
        {data.map((d, i) => {
          const pct = pctOf(d.count);
          return (
            <li key={d.mode}>
              <button
                type="button"
                onClick={() => router.push(modeHref(d.mode, extraQuery))}
                title={`Open ${d.count} ${d.mode} policies`}
                onMouseEnter={() => setActive(i)}
                onFocus={() => setActive(i)}
                onBlur={() => setActive(null)}
                className={`w-full cursor-pointer rounded-lg px-2 py-1.5 text-left transition-colors ${active === i ? "bg-slate-50" : ""}`}
              >
                <span className="flex items-center gap-2 text-[13px]">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: PALETTE[i % PALETTE.length] }} />
                  <span className="flex-1 whitespace-nowrap font-medium text-slate-700">{d.mode}</span>
                  <span className="tabular font-semibold text-slate-900">{d.count}</span>
                  <span className="tabular w-10 shrink-0 text-right text-xs text-slate-400">{pct}%</span>
                </span>
                <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-slate-100">
                  <span className="block h-full rounded-full" style={{ width: `${pct}%`, background: PALETTE[i % PALETTE.length] }} />
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
/* ───────────────────────── Commission trend (area) ───────────────────────── */
export function CommissionChart({ data }: { data: { month: string; premium: number; commission: number }[] }) {
  if (!data.length) return <Empty text="No commission bills imported yet" />;
  return (
    <div className="h-56 w-full min-w-0 sm:h-64">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 10, right: 6, left: -6, bottom: 0 }}>
          <defs>
            <linearGradient id="g-commission" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#ec4899" stopOpacity={0.3} />
              <stop offset="100%" stopColor="#ec4899" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke={GRID} strokeDasharray="4 4" />
          <XAxis dataKey="month" tickFormatter={monthLabel} tick={AXIS} axisLine={false} tickLine={false} dy={6} minTickGap={6} />
          <YAxis tick={AXIS} axisLine={false} tickLine={false} width={56} tickFormatter={(v: number) => compactINR(v)} />
          <Tooltip
            cursor={{ stroke: "#d4d4d4", strokeDasharray: "4 4" }}
            content={(p) => (
              <ChartTooltip
                {...(p as unknown as TipProps)}
                title={(l) => monthLabel(l)}
                rows={(pl) => [
                  { color: "#ec4899", name: "Commission", value: `₹${Number(pl[0].payload?.commission).toLocaleString("en-IN")}` },
                  { color: "#a3a3a3", name: "Premium", value: `₹${Number(pl[0].payload?.premium).toLocaleString("en-IN")}` },
                ]}
              />
            )}
          />
          <Area
            type="monotone"
            dataKey="commission"
            stroke="#ec4899"
            strokeWidth={2.5}
            fill="url(#g-commission)"
            dot={{ r: 3, fill: "#fff", stroke: "#ec4899", strokeWidth: 1.5 }}
            activeDot={{ r: 4.5, fill: "#ec4899", stroke: "#fff", strokeWidth: 2 }}
            animationDuration={500}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
