import { cn } from "@/lib/utils/cn";
import { policyStatus, statusText, STATUS_TONE, type StatusPolicy } from "@/lib/utils/policy-status";

/** LIC-rule status pill (In force / Grace / Lapsed / Paid-up / Fully paid / Matured), optionally with its explanation. */
export function PolicyStatusBadge({ policy, detail = false, className }: { policy: StatusPolicy; detail?: boolean; className?: string }) {
  const s = policyStatus(policy);
  const t = statusText(s);
  return (
    <span className={cn("inline-flex flex-col items-start gap-1", className)}>
      <span className={cn("inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1", STATUS_TONE[s.code])} title={t.detail}>
        {t.label}
      </span>
      {detail && <span className="text-xs font-normal text-muted-foreground">{t.detail}</span>}
    </span>
  );
}
