import type { LeadStatus } from "./schema";

export const STATUS_STYLE: Record<LeadStatus, { label: string; cls: string }> = {
  DRAFT: { label: "Draft", cls: "bg-amber-50 text-amber-800 ring-amber-200" },
  COMPLETED: { label: "Completed", cls: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
  EXPORTED: { label: "Exported", cls: "bg-blue-50 text-blue-700 ring-blue-200" },
  CONVERTED: { label: "Converted", cls: "bg-teal-50 text-teal-700 ring-teal-200" },
};
