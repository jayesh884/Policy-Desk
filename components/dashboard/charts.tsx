"use client";

import { useState } from "react";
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

/* Modern palette: indigo → sky → teal → amber → violet → slate */
const PALETTE = ["#6366f1", "#38bdf8", "#2dd4bf", "#f59e0b", "#a78bfa", "#94a3b8", "#f472b6"];
const AXIS = { fontSize: 11.5, fill: "#94a3b8" };
const GRID = "#eef1f6";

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
}: TipProps & {
  title: (label: string) => string;
  rows: (p: readonly TipItem[]) => { color: string; name: string; value: string }[];
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="min-w-[150px] rounded-xl border border-slate-200/80 bg-white/95 px-3.5 py-2.5 text-[12.5px] shadow-[0_12px_32px_-8px_rgb(15_23_42/0.22)] backdrop-blur">
      <p className="mb-1.5 font-semibold text-slate-900">{title(String(label ?? ""))}</p>
      {rows(payload).map((r) => (
        <div key={r.name} className="flex items-center gap-2 text-slate-600">
          <span className="h-2 w-2 rounded-full" style={{ background: r.color }} />
          <span className="flex-1">{r.name}</span>
          <span className="tabular font-semibold text-slate-900">{r.value}</span>
        </div>
      ))}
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
  if (!data.length) return <Empty text="No F.U.P. data yet" />;
  const kind = (m: string) => (m < currentMonth ? "overdue" : m === currentMonth ? "current" : "upcoming");
  return (
    <div className="h-56 w-full min-w-0 sm:h-64 xl:h-[340px]">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 10, right: 4, left: -20, bottom: 0 }} barCategoryGap="22%">
          <defs>
            <linearGradient id="g-overdue" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fb7185" />
              <stop offset="100%" stopColor="#fda4af" stopOpacity={0.55} />
            </linearGradient>
            <linearGradient id="g-current" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#f59e0b" />
              <stop offset="100%" stopColor="#fcd34d" stopOpacity={0.6} />
            </linearGradient>
            <linearGradient id="g-upcoming" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#6366f1" />
              <stop offset="100%" stopColor="#a5b4fc" stopOpacity={0.6} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke={GRID} strokeDasharray="4 4" />
          <XAxis dataKey="month" tickFormatter={monthLabel} tick={AXIS} axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={6} dy={6} />
          <YAxis allowDecimals={false} tick={AXIS} axisLine={false} tickLine={false} width={44} />
          <Tooltip
            cursor={{ fill: "#f1f5f9", radius: 8 }}
            content={(p) => (
              <ChartTooltip
                {...(p as unknown as TipProps)}
                title={(l) => `F.U.P. ${monthLabel(l)}`}
                rows={(pl) => [
                  {
                    color: { overdue: "#fb7185", current: "#f59e0b", upcoming: "#6366f1" }[kind(String(pl[0].payload?.month))],
                    name: { overdue: "Overdue", current: "Due this month", upcoming: "Upcoming" }[kind(String(pl[0].payload?.month))],
                    value: `${pl[0].value} policies`,
                  },
                ]}
              />
            )}
          />
          <Bar dataKey="count" radius={[8, 8, 3, 3]} maxBarSize={42} animationDuration={500}>
            {data.map((d) => (
              <Cell key={d.month} fill={`url(#g-${kind(d.month)})`} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/* ───────────────────────── Payment modes (donut) ───────────────────────── */
export function ModeChart({ data }: { data: { mode: string; count: number }[] }) {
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
              onClick={(_, i) => setActive((cur) => (cur === i ? null : i))}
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
              <span className="tabular text-2xl font-bold leading-none text-slate-900">{sel.count}</span>
              <span className="mt-1 text-[12px] font-semibold" style={{ color: PALETTE[active! % PALETTE.length] }}>
                {sel.mode}
              </span>
              <span className="text-[11px] text-slate-500">{pctOf(sel.count)}% of policies</span>
            </>
          ) : (
            <>
              <span className="tabular text-2xl font-bold leading-none text-slate-900">{total}</span>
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
                onMouseEnter={() => setActive(i)}
                onFocus={() => setActive(i)}
                onBlur={() => setActive(null)}
                className={`w-full rounded-lg px-2 py-1.5 text-left transition-colors ${active === i ? "bg-slate-50" : ""}`}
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
              <stop offset="0%" stopColor="#14b8a6" stopOpacity={0.35} />
              <stop offset="100%" stopColor="#14b8a6" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke={GRID} strokeDasharray="4 4" />
          <XAxis dataKey="month" tickFormatter={monthLabel} tick={AXIS} axisLine={false} tickLine={false} dy={6} minTickGap={6} />
          <YAxis tick={AXIS} axisLine={false} tickLine={false} width={56} tickFormatter={(v: number) => compactINR(v)} />
          <Tooltip
            cursor={{ stroke: "#cbd5e1", strokeDasharray: "4 4" }}
            content={(p) => (
              <ChartTooltip
                {...(p as unknown as TipProps)}
                title={(l) => monthLabel(l)}
                rows={(pl) => [
                  { color: "#14b8a6", name: "Commission", value: `₹${Number(pl[0].payload?.commission).toLocaleString("en-IN")}` },
                  { color: "#6366f1", name: "Premium", value: `₹${Number(pl[0].payload?.premium).toLocaleString("en-IN")}` },
                ]}
              />
            )}
          />
          <Area
            type="monotone"
            dataKey="commission"
            stroke="#14b8a6"
            strokeWidth={2.5}
            fill="url(#g-commission)"
            dot={{ r: 3, fill: "#fff", stroke: "#14b8a6", strokeWidth: 2 }}
            activeDot={{ r: 5, fill: "#14b8a6", stroke: "#fff", strokeWidth: 2 }}
            animationDuration={500}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
