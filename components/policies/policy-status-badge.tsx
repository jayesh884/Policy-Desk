import { cn } from "@/lib/utils/cn";
import { policyStatus, statusText, STATUS_TONE, type StatusPolicy } from "@/lib/utils/policy-status";

/** LIC-rule status pill (In force / Grace / Lapsed / Paid-up / Fully paid / Matured), optionally with its explanation. */
export function PolicyStatusBadge({
  policy,
  detail = false,
  compact = false,
  className,
}: {
  policy: StatusPolicy;
  detail?: boolean;
  /** Narrow columns (phone cards): smaller pill that may wrap onto two lines. */
  compact?: boolean;
  className?: string;
}) {
  const s = policyStatus(policy);
  const t = statusText(s);
  return (
    <span className={cn("inline-flex flex-col gap-1", compact ? "items-end" : "items-start", className)}>
      <span
        className={cn(
          "inline-flex items-center rounded-full font-semibold ring-1",
          compact ? "max-w-full px-2 py-0.5 text-center text-[11px] leading-tight" : "whitespace-nowrap px-2.5 py-0.5 text-xs",
          STATUS_TONE[s.code],
        )}
        title={t.detail}
      >
        {t.label}
      </span>
      {detail && <span className="text-xs font-normal text-muted-foreground">{t.detail}</span>}
    </span>
  );
}
