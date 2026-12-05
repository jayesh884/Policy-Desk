import { z } from "zod";
import { PAYMENT_MODES } from "@/lib/utils/normalize";
import { customerSchema } from "@/lib/validations/customer";

const isoDate = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a valid date")
  .or(z.literal(""))
  .transform((v) => (v === "" ? null : v))
  .nullable()
  .optional();

const amount = z
  .union([z.string(), z.number()])
  .transform((v) => (v === "" || v === null ? null : Number(v)))
  .refine((v) => v === null || (Number.isFinite(v) && v >= 0 && v < 1e12), "Enter a valid amount")
  .nullable()
  .optional();

const optText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Use at most ${max} characters`)
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .optional();

export const policySchema = z.object({
  customer_id: z
    .string()
    .uuid()
    .or(z.literal(""))
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .optional(),
  agency_code: z
    .string()
    .trim()
    .toUpperCase()
    .transform((v) => v.replace(/^LIC/, ""))
    .pipe(z.string().regex(/^[0-9A-Z]{4,12}$/, "Enter a valid agency code")),
  policy_number: z.string().trim().regex(/^\d{6,12}$/, "Policy number must contain 6–12 digits"),
  policyholder_name: z.string().trim().min(2, "Name is required").max(150),
  /** "YYYY-MM" from <input type="month"> */
  fup_month: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}$/, "Enter a valid month")
    .or(z.literal(""))
    .transform((v) => (v === "" ? null : `${v}-01`))
    .nullable()
    .optional(),
  sum_assured: amount,
  plan_term_premium_term: z
    .string()
    .trim()
    .max(30)
    .refine((v) => v === "" || /^\d{1,4}[/-]\d{1,3}([/-]\d{1,3})?$/.test(v), "Use the form plan/term/ppt, e.g. 834/24/19")
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .optional(),
  date_of_commencement: isoDate,
  maturity_date: isoDate,
  payment_mode: z
    .enum(PAYMENT_MODES as [string, ...string[]])
    .or(z.literal(""))
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .optional(),
  premium_amount: amount,
  policy_status: z
    .string()
    .trim()
    .max(40)
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .optional(),
  // Benefits & nominee (as shown on the policy page).
  maturity_amount: amount,
  age100_benefit: amount,
  last_premium_date: isoDate,
  nominee_name: optText(150),
  nominee_relation: optText(60),
  nominee_age: z
    .union([z.string(), z.number()])
    .transform((v) => (v === "" || v === null ? null : Number(v)))
    .refine((v) => v === null || (Number.isInteger(v) && v >= 0 && v <= 120), "Enter an age between 0 and 120")
    .nullable()
    .optional(),
  // Contact of the linked customer (saved on the customer, shown on every policy of theirs).
  contact_mobile: customerSchema.shape.mobile_number,
  contact_email: customerSchema.shape.email,
  reason: z.string().trim().max(300).optional(),
});

export type PolicyInput = z.input<typeof policySchema>;
