import { formatDate, formatINR, formatMonth } from "./format.ts";
import { MANUAL_STATUSES } from "./policy-status.ts";

/** Formats a history/proposed-change value for display based on the field name. */
export function displayFieldValue(field: string, value: string | null | undefined): string {
  if (field === "policy.manual_status") return value ? MANUAL_STATUSES[value]?.label ?? value : "— (LIC rules)";
  if (value === null || value === undefined || value === "") return "—";
  if (field.endsWith("first_unpaid_premium") || field.endsWith("due_list_month")) return formatMonth(value);
  if (field.endsWith("date_of_commencement") || field.endsWith("date_of_birth") || field.endsWith("maturity_date")) return formatDate(value);
  if (field.endsWith("sum_assured") || field.endsWith("premium_amount") || field.endsWith("total_premium")) return formatINR(value);
  return value;
}
