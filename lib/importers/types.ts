import type { PaymentMode } from "../utils/normalize.ts";

export type ImportType = "EXCEL_MASTER" | "PREMIUM_DUE_LIST" | "COMMISSION_BILL";

/** A problem with the file as a whole (wrong columns, unreadable PDF, totals mismatch...). */
export interface FileIssue {
  level: "error" | "warning";
  message: string;
}

/** Common shape for one extracted row before reconciliation. */
export interface ParsedRow<T> {
  rowNumber: number;
  source: Record<string, string | number | null>;
  /** Present when the row passed validation. */
  value: T | null;
  errors: string[];
  warnings: string[];
}

export interface ExcelMasterValue {
  agency_code: string;
  policy_number: string;
  policyholder_name: string;
  name_key: string;
  first_unpaid_premium: string | null;
  first_unpaid_premium_source: string | null;
  sum_assured: number | null;
  plan_term_premium_term: string | null;
  plan_number: string | null;
  policy_term: number | null;
  premium_paying_term: number | null;
  date_of_commencement: string | null;
  payment_mode: PaymentMode | null;
  premium_amount: number | null;
  mobile_number: string | null;
  address: string | null;
  date_of_birth: string | null;
  maturity_date: string | null;
  /** "No premium due" when LIC prints F.U.P. as 99/99/9999. */
  policy_status: string | null;
}

export interface DueListValue {
  agency_code: string;
  policy_number: string;
  policyholder_name: string;
  name_key: string;
  date_of_commencement: string;
  plan_term: string;
  plan_number: string;
  policy_term: number | null;
  payment_mode: PaymentMode;
  payment_mode_source: string;
  first_unpaid_premium: string;
  first_unpaid_premium_source: string;
  flag: string | null;
  installment_premium: number;
  installments_due: number;
  gst: number;
  total_premium: number;
  estimated_commission: number;
  due_month: string;
}

export interface CommissionValue {
  agency_code: string;
  policy_number: string;
  policyholder_name: string;
  plan_term: string;
  due_date: string;
  risk_date: string;
  cbo: string;
  adjustment_date: string;
  premium: number;
  commission: number;
}

export interface ParsedFile<T> {
  importType: ImportType;
  agencyCode: string | null;
  /** First day of the reporting month (due month / commission month). */
  reportingPeriod: string | null;
  batchLabel: string | null;
  sourceDocumentId: string | null;
  rows: ParsedRow<T>[];
  issues: FileIssue[];
  meta: Record<string, string | number | null>;
}
