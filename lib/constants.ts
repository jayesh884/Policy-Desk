import type { BadgeVariant } from "@/components/ui/primitives";

export const IMPORT_TYPE_LABEL: Record<string, string> = {
  EXCEL_MASTER: "Excel Master",
  PREMIUM_DUE_LIST: "Premium Due List",
  COMMISSION_BILL: "Commission Bill",
};

export const BATCH_STATUS: Record<string, { label: string; variant: BadgeVariant }> = {
  STAGED: { label: "Awaiting review", variant: "warning" },
  APPLIED: { label: "Applied", variant: "success" },
  DISCARDED: { label: "Discarded", variant: "neutral" },
};

export const CLASSIFICATION: Record<string, { label: string; variant: BadgeVariant; description: string }> = {
  NEW_POLICY: { label: "New policy", variant: "info", description: "Not in Policy Master yet" },
  UNCHANGED: { label: "Unchanged", variant: "neutral", description: "Matches stored data" },
  CHANGED: { label: "Changes", variant: "violet", description: "Some fields will be updated" },
  FUP_CHANGED: { label: "F.U.P. update", variant: "success", description: "F.U.P. moves forward" },
  UNMATCHED: { label: "Unmatched", variant: "warning", description: "No matching policy" },
  DUPLICATE: { label: "Duplicate", variant: "neutral", description: "Repeated or already recorded" },
  INVALID: { label: "Invalid", variant: "danger", description: "Failed validation" },
  CONFLICT: { label: "Conflict", variant: "danger", description: "Needs your decision" },
  MANUAL_REVIEW: { label: "Review", variant: "warning", description: "Could not be decided automatically" },
  COMMISSION: { label: "Commission", variant: "default", description: "Commission entry for a known policy" },
};

export const DECISION: Record<string, { label: string; variant: BadgeVariant }> = {
  PENDING: { label: "Pending", variant: "warning" },
  APPROVED: { label: "Approved", variant: "success" },
  REJECTED: { label: "Skipped", variant: "neutral" },
};

export const FIELD_LABEL: Record<string, string> = {
  "policy.policyholder_name": "Policyholder name",
  "policy.first_unpaid_premium": "F.U.P.",
  "policy.first_unpaid_premium_source": "F.U.P. (source text)",
  "policy.sum_assured": "Sum assured",
  "policy.plan_term_premium_term": "Plan/T/PT",
  "policy.plan_number": "Plan",
  "policy.policy_term": "Term",
  "policy.premium_paying_term": "Premium paying term",
  "policy.date_of_commencement": "D.O.C.",
  "policy.payment_mode": "Mode",
  "policy.premium_amount": "Premium",
  "policy.policy_status": "Status",
  "policy.manual_status": "Status (marked)",
  "policy.maturity_date": "Maturity date",
  "policy.customer_id": "Customer link",
  "policy.due_list_month": "Due list month",
  "policy.due_list_flag": "Due list flag",
  "policy.due_list_installments": "Installments due",
  "policy.due_list_total_premium": "Total due",
  "policy.created": "Policy created",
  "policy.height_cm": "Height (cm)",
  "policy.weight_kg": "Weight (kg)",
  "customer.full_name": "Customer name",
  "customer.date_of_birth": "Date of birth",
  "customer.mobile_number": "Mobile",
  "customer.address": "Address",
  "customer.email": "Email",
};

export const FLAG_LABEL: Record<string, string> = {
  FY: "First year",
  ST: "2nd/3rd year",
  LP: "Last premium",
  MT: "Matures after this due",
};
