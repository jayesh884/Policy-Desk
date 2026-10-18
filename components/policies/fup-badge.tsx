import { Badge } from "@/components/ui/primitives";
import { currentMonthIso, formatMonth } from "@/lib/utils/format";
import { todayIst } from "@/lib/utils/policy-status";

/**
 * F.U.P. month with a status colour: overdue (red), this month (amber), upcoming (neutral).
 * A matured policy has no premium left, so it shows "Matured" instead of an F.U.P.
 * A policy marked surrendered / death claim / closed is never "due": its F.U.P. stays grey.
 */
export function FupBadge({ fup, maturity, marked }: { fup: string | null; maturity?: string | null; marked?: string | null }) {
  if (maturity && maturity <= todayIst() && !marked) return <Badge variant="info">Matured</Badge>;
  if (!fup) return <Badge variant="neutral">No F.U.P.</Badge>;
  const now = currentMonthIso();
  const variant = marked ? "neutral" : fup < now ? "danger" : fup === now ? "warning" : "neutral";
  return (
    <Badge variant={variant} className="tabular">
      {formatMonth(fup)}
    </Badge>
  );
}
