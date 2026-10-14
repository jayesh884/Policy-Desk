import { Badge } from "@/components/ui/primitives";
import { currentMonthIso, formatMonth } from "@/lib/utils/format";

/** F.U.P. month with a status colour: overdue (red), this month (amber), upcoming (neutral). */
export function FupBadge({ fup }: { fup: string | null }) {
  if (!fup) return <Badge variant="neutral">No F.U.P.</Badge>;
  const now = currentMonthIso();
  const variant = fup < now ? "danger" : fup === now ? "warning" : "neutral";
  return (
    <Badge variant={variant} className="tabular">
      {formatMonth(fup)}
    </Badge>
  );
}
