import * as React from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils/cn";
import { Button } from "./button";

/* ─────────────────────────────── PageHeader ─────────────────────────────── */
export function PageHeader({
  title,
  description,
  actions,
  back,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  back?: { href: string; label: string };
}) {
  return (
    <div className="mb-5 flex min-w-0 flex-col gap-3 md:mb-6 lg:flex-row lg:items-end lg:justify-between">
      {/* Keeps a readable width; many action buttons wrap instead of squeezing the title. */}
      <div className="min-w-0 lg:min-w-[300px] lg:max-w-[50%] lg:flex-1">
        {back && (
          <Link
            href={back.href}
            className="mb-1.5 inline-flex items-center gap-1 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            <ChevronLeft className="h-4 w-4" />
            {back.label}
          </Link>
        )}
        <h1 className="break-words text-xl font-bold tracking-tight text-slate-900 md:text-[26px]">
          {title}
        </h1>
        {description && (
          <div className="mt-1 text-sm text-muted-foreground">{description}</div>
        )}
      </div>
      {actions && (
        <div className="flex min-w-0 flex-wrap gap-2 lg:justify-end">{actions}</div>
      )}
    </div>
  );
}

/* ─────────────────────────────── EmptyState ─────────────────────────────── */
export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
}: {
  icon: LucideIcon;
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center justify-center px-6 py-12 text-center", className)}>
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-500 ring-1 ring-indigo-100">
        <Icon className="h-6 w-6" />
      </div>
      <p className="font-semibold text-foreground">{title}</p>
      {description && (
        <p className="mt-1 max-w-sm text-sm text-muted-foreground">{description}</p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

/* ──────────────────────────────── StatCard ──────────────────────────────── */
const TONE_ICON_BG: Record<string, string> = {
  default: "bg-indigo-50 text-indigo-600 ring-indigo-100",
  warning: "bg-amber-50 text-amber-600 ring-amber-100",
  danger: "bg-rose-50 text-rose-600 ring-rose-100",
  success: "bg-emerald-50 text-emerald-600 ring-emerald-100",
};
const TONE_HOVER_BORDER: Record<string, string> = {
  default: "hover:border-indigo-200",
  warning: "hover:border-amber-200",
  danger: "hover:border-rose-200",
  success: "hover:border-emerald-200",
};

export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  href,
  tone = "default",
}: {
  label: string;
  value: React.ReactNode;
  hint?: string;
  icon: LucideIcon;
  href?: string;
  tone?: "default" | "warning" | "danger" | "success";
}) {
  const body = (
    <div
      className={cn(
        "group relative flex h-full min-w-0 items-start justify-between gap-3 overflow-hidden rounded-2xl border border-slate-200/70 bg-white p-4 shadow-[0_1px_2px_rgb(15_23_42/0.04)] transition-[border-color,box-shadow,transform] duration-150 hover:-translate-y-px hover:shadow-[0_8px_24px_-8px_rgb(15_23_42/0.12)] sm:p-5",
        TONE_HOVER_BORDER[tone],
      )}
    >
      <div className="min-w-0 flex-1">
        <p className="line-clamp-2 text-[12.5px] font-medium text-slate-500">
          {label}
        </p>
        <p className="tabular mt-2 break-words text-[22px] font-bold leading-none tracking-tight text-slate-900 sm:text-[28px]">
          {value}
        </p>
        {hint && (
          <p className="mt-2 line-clamp-2 text-[11.5px] leading-snug text-slate-500 sm:text-xs">
            {hint}
          </p>
        )}
      </div>
      <div
        className={cn(
          "hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl ring-1 transition-transform duration-150 group-hover:scale-105 min-[400px]:flex",
          TONE_ICON_BG[tone],
        )}
      >
        <Icon className="h-5 w-5" />
      </div>
    </div>
  );

  return href ? (
    <Link
      href={href}
      className="block min-w-0 rounded-2xl focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {body}
    </Link>
  ) : (
    body
  );
}

/* ─────────────────────────────── Pagination ─────────────────────────────── */
export function Pagination({
  page,
  pageSize,
  total,
  makeHref,
}: {
  page: number;
  pageSize: number;
  total: number;
  makeHref: (page: number) => string;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3 text-sm">
      <p className="text-muted-foreground">
        {from}–{to} of {total.toLocaleString("en-IN")}
      </p>
      <div className="flex items-center gap-2">
        <Button variant="outline" size="sm" asChild disabled={page <= 1}>
          {page <= 1 ? (
            <span aria-disabled className="pointer-events-none opacity-50">
              <ChevronLeft /> Prev
            </span>
          ) : (
            <Link href={makeHref(page - 1)}>
              <ChevronLeft /> Prev
            </Link>
          )}
        </Button>
        <span className="tabular text-sm font-medium text-muted-foreground">
          {page}/{pages}
        </span>
        <Button variant="outline" size="sm" asChild>
          {page >= pages ? (
            <span aria-disabled className="pointer-events-none opacity-50">
              Next <ChevronRight />
            </span>
          ) : (
            <Link href={makeHref(page + 1)}>
              Next <ChevronRight />
            </Link>
          )}
        </Button>
      </div>
    </div>
  );
}

/* ───────────────────────────────── Field ─────────────────────────────────── */
export function Field({
  label,
  children,
  className,
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("min-w-0", className)}>
      <dt className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
        {label}
      </dt>
      <dd className="mt-1 break-words text-sm font-medium text-slate-900">{children ?? "—"}</dd>
    </div>
  );
}
