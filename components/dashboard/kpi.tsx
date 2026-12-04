import Link from "next/link";
import { ArrowUpRight, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils/cn";

/*
 * Dashboard accents. The theme is mono; blue / teal / emerald / amber / orange / rose / pink stay coloured,
 * so the dashboard uses only those.
 */
export type Tone = "blue" | "teal" | "emerald" | "amber" | "orange" | "rose" | "pink";

const GRADIENT: Record<Tone, string> = {
  blue: "from-blue-500 to-blue-600",
  teal: "from-teal-500 to-emerald-600",
  emerald: "from-emerald-500 to-teal-600",
  amber: "from-amber-500 to-orange-500",
  orange: "from-orange-500 to-rose-500",
  rose: "from-rose-500 to-pink-600",
  pink: "from-pink-500 to-rose-500",
};
const SOFT: Record<Tone, { chip: string; bar: string; hover: string }> = {
  blue: { chip: "bg-blue-50 text-blue-600 ring-blue-100", bar: "bg-blue-500", hover: "hover:border-blue-200" },
  teal: { chip: "bg-teal-50 text-teal-600 ring-teal-100", bar: "bg-teal-500", hover: "hover:border-teal-200" },
  emerald: { chip: "bg-emerald-50 text-emerald-600 ring-emerald-100", bar: "bg-emerald-500", hover: "hover:border-emerald-200" },
  amber: { chip: "bg-amber-50 text-amber-600 ring-amber-100", bar: "bg-amber-500", hover: "hover:border-amber-200" },
  orange: { chip: "bg-orange-50 text-orange-600 ring-orange-100", bar: "bg-orange-500", hover: "hover:border-orange-200" },
  rose: { chip: "bg-rose-50 text-rose-600 ring-rose-100", bar: "bg-rose-500", hover: "hover:border-rose-200" },
  pink: { chip: "bg-pink-50 text-pink-600 ring-pink-100", bar: "bg-pink-500", hover: "hover:border-pink-200" },
};

/** Headline KPI: solid gradient tile with a large faded icon. */
export function KpiTile({ label, value, hint, icon: Icon, href, tone }: { label: string; value: React.ReactNode; hint?: string; icon: LucideIcon; href: string; tone: Tone }) {
  return (
    <Link
      href={href}
      className={cn(
        "group relative block min-w-0 cursor-pointer overflow-hidden rounded-xl bg-gradient-to-br p-4 text-white shadow-[0_12px_28px_-16px_rgb(0_0_0/0.5)] transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-[0_18px_36px_-16px_rgb(0_0_0/0.55)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-950 focus-visible:ring-offset-2 motion-reduce:transition-none motion-reduce:hover:translate-y-0 sm:p-5",
        GRADIENT[tone],
      )}
    >
      <Icon aria-hidden className="absolute -right-4 -top-4 h-24 w-24 opacity-15 transition-transform duration-300 group-hover:scale-110 motion-reduce:transition-none" />
      <p className="relative flex items-center gap-1.5 text-[12.5px] font-medium text-white/85">
        <Icon className="h-4 w-4" />
        <span className="line-clamp-1">{label}</span>
        <ArrowUpRight className="ml-auto h-4 w-4 opacity-0 transition-opacity duration-200 group-hover:opacity-100" />
      </p>
      <p className="tabular relative mt-3 break-words text-[26px] font-semibold leading-none tracking-[-0.03em] sm:text-[32px]">{value}</p>
      {hint && <p className="relative mt-2 line-clamp-2 text-xs text-white/80">{hint}</p>}
    </Link>
  );
}

/** Secondary KPI: white tile with a coloured top bar and icon chip. */
export function KpiCard({ label, value, hint, icon: Icon, href, tone }: { label: string; value: React.ReactNode; hint?: string; icon: LucideIcon; href: string; tone: Tone }) {
  const s = SOFT[tone];
  return (
    <Link
      href={href}
      className={cn(
        "group relative flex min-w-0 cursor-pointer items-start gap-3 overflow-hidden rounded-xl border border-neutral-200 bg-white p-4 transition-[border-color,box-shadow] duration-200 hover:shadow-[0_10px_24px_-16px_rgb(0_0_0/0.3)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-950 focus-visible:ring-offset-2 sm:p-5",
        s.hover,
      )}
    >
      <span aria-hidden className={cn("absolute inset-x-0 top-0 h-1", s.bar)} />
      <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ring-1", s.chip)}>
        <Icon className="h-5 w-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[12.5px] font-medium text-neutral-500">{label}</span>
        <span className="tabular mt-1 block break-words text-[22px] font-semibold leading-tight tracking-[-0.03em] text-neutral-950">{value}</span>
        {hint && <span className="mt-1 block line-clamp-2 text-xs text-neutral-500">{hint}</span>}
      </span>
    </Link>
  );
}

/** Card title with a coloured icon chip. */
export function PanelTitle({ icon: Icon, tone, children }: { icon: LucideIcon; tone: Tone; children: React.ReactNode }) {
  return (
    <span className="flex items-center gap-2.5">
      <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ring-1", SOFT[tone].chip)}>
        <Icon className="h-4 w-4" />
      </span>
      <span className="min-w-0">{children}</span>
    </span>
  );
}

/** Thin coloured bar along the top of a card (card needs overflow-hidden). */
export function PanelBar({ tone }: { tone: Tone }) {
  return <div aria-hidden className={cn("h-1", SOFT[tone].bar)} />;
}

/** Initials in a gradient circle. */
export function Initials({ name, tone }: { name: string; tone: Tone }) {
  const text = name
    .split(/[\s/]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
  return (
    <span aria-hidden className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br text-xs font-semibold text-white", GRADIENT[tone])}>
      {text}
    </span>
  );
}
