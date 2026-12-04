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
        <h1 className="break-words text-xl font-semibold tracking-[-0.025em] text-neutral-950 md:text-[28px]">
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
      <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-lg border border-neutral-200 bg-white text-neutral-500 shadow-[0_1px_2px_rgb(0_0_0/0.04)]">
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
const TONE_ICON: Record<string, string> = {
  default: "text-neutral-400",
  warning: "text-amber-600",
  danger: "text-rose-600",
  success: "text-emerald-600",
};
const TONE_DOT: Record<string, string> = {
  default: "bg-neutral-300",
  warning: "bg-amber-500",
  danger: "bg-rose-500",
  success: "bg-emerald-500",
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
        "group relative flex h-full min-w-0 items-start justify-between gap-3 overflow-hidden rounded-xl border border-neutral-200 bg-white p-4 shadow-[0_1px_2px_rgb(0_0_0/0.03)] transition-[border-color,box-shadow] duration-150 sm:p-5",
        href && "hover:border-neutral-300 hover:shadow-[0_6px_20px_-10px_rgb(0_0_0/0.15)]",
      )}
    >
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 text-[12.5px] font-medium text-neutral-500">
          <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", TONE_DOT[tone])} />
          <span className="line-clamp-2">{label}</span>
        </p>
        <p className="tabular mt-3 break-words text-[22px] font-semibold leading-none tracking-[-0.03em] text-neutral-950 sm:text-[28px]">
          {value}
        </p>
        {hint && (
          <p className="mt-2 line-clamp-2 text-[11.5px] leading-snug text-neutral-500 sm:text-xs">
            {hint}
          </p>
        )}
      </div>
      <div
        className={cn(
          "hidden shrink-0 transition-colors duration-150 group-hover:text-neutral-900 min-[400px]:block",
          TONE_ICON[tone],
        )}
      >
        <Icon className="h-[18px] w-[18px]" />
      </div>
    </div>
  );

  return href ? (
    <Link
      href={href}
      className="block min-w-0 rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
      <dt className="text-xs font-medium text-neutral-500">
        {label}
      </dt>
      <dd className="mt-1 break-words text-sm font-medium text-neutral-950">{children ?? "—"}</dd>
    </div>
  );
}
