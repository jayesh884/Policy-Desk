/*
 * "Create New Lead" — proposal details from LIC Form 300 (adult) and Form 360 (child).
 * One definition drives the wizard, the completion check and the PDF.
 *
 * Data shape: data[sectionId][fieldKey] = value; repeaters are arrays of row objects.
 * A child lead reuses the adult section ids for the proposer (personal, kyc, occupation, …),
 * so switching on the Premium Waiver Rider reuses what was already typed for the parent.
 */
import { planChoices } from "@/lib/lic-plans";

export type LeadKind = "ADULT" | "CHILD";
export type LeadStatus = "DRAFT" | "COMPLETED" | "EXPORTED" | "CONVERTED";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Values = Record<string, any>;
export type LeadData = Record<string, Values>;
export interface Ctx {
  kind: LeadKind;
  data: LeadData;
}

export type FieldType =
  | "text" // free text
  | "upper" // names & addresses: stored in CAPITALS
  | "textarea"
  | "number" // integers (years, cm …)
  | "decimal"
  | "amount" // ₹
  | "phone" // 10 digits
  | "pin" // 6 digits
  | "pan" // ABCDE1234F
  | "ifsc"
  | "email"
  | "aadhaar4" // last 4 digits only
  | "account" // bank account number
  | "date"
  | "select"
  | "yesno"
  | "multi"
  | "check"
  | "photo"
  | "signature";

export interface Field {
  key: string;
  label: string;
  type: FieldType;
  required?: boolean;
  options?: readonly string[];
  /** select: last option "Other" opens a text box stored in `${key}Other`. */
  other?: boolean;
  /** Visible only when true; `v` is the section values (or the repeater row). */
  show?: (v: Values, ctx: Ctx) => boolean;
  /** Read-only computed value (age, BMI). */
  computed?: (v: Values, ctx: Ctx) => string;
  hint?: string;
  placeholder?: string;
  /** Takes the full row on wider screens. */
  wide?: boolean;
  /** Initial value for a new lead / row. */
  initial?: unknown;
  /** When the field applies, printed on the blank form (e.g. "if working"). */
  when?: string;
  /** Blank form: only for these lead kinds. */
  kinds?: LeadKind[];
}

export interface Repeater {
  key: string;
  label: string;
  addLabel: string;
  fields: Item[];
  show?: (v: Values, ctx: Ctx) => boolean;
  /** Columns printed in the PDF table (field keys). */
  columns: string[];
  /** Starting rows (e.g. Father, Mother). */
  seed?: (ctx: Ctx) => Values[];
  min?: number;
  when?: string;
}

export type Item = Field | { repeat: Repeater } | { heading: string; show?: (v: Values, ctx: Ctx) => boolean };

export interface Section {
  id: string;
  title: (ctx: Ctx) => string;
  /** Short name for the jump list. */
  short: string;
  items: Item[];
  show?: (ctx: Ctx) => boolean;
  /** Extra completion checks (e.g. nominee shares add up to 100%). */
  check?: (v: Values, ctx: Ctx) => string[];
  /** Note printed under the heading on the blank form. */
  blankNote?: (kind: LeadKind) => string | null;
}

/* ───────────────────────────── Options ───────────────────────────── */
export const YES = "Yes";
export const NO = "No";
const GENDERS = ["Male", "Female", "Third Gender"] as const;
export const STATES = [
  "Andaman and Nicobar Islands", "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chandigarh", "Chhattisgarh",
  "Dadra and Nagar Haveli and Daman and Diu", "Delhi", "Goa", "Gujarat", "Haryana", "Himachal Pradesh", "Jammu and Kashmir",
  "Jharkhand", "Karnataka", "Kerala", "Ladakh", "Lakshadweep", "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya",
  "Mizoram", "Nagaland", "Odisha", "Puducherry", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana", "Tripura",
  "Uttar Pradesh", "Uttarakhand", "West Bengal",
] as const;
const DISEASES = ["Diabetes", "BP", "Heart", "Thyroid", "Asthma", "Kidney", "Liver", "Cancer", "Mental health", "Other"] as const;
const RIDERS_ADULT = ["Term Rider", "Critical Illness Rider", "Accident Benefit Rider", "Premium Waiver Rider", "None"] as const;
const RIDERS_CHILD = ["Term Rider", "Critical Illness Rider", "Accident Benefit Rider", "None"] as const;
export const MODES = ["Yearly", "Half-Yearly", "Quarterly", "Monthly (NACH)", "Single"] as const;
export const PLAN_OPTIONS = [...planChoices().map((p) => `${p.name} (${p.no})`), "Other"];
export const TARUN_OPTIONS = [
  "Option 1 – No survival benefit; full sum assured paid at maturity (age 25)",
  "Option 2 – 5% of sum assured every year from age 20 to 24",
  "Option 3 – 10% of sum assured every year from age 20 to 24",
  "Option 4 – 15% of sum assured every year from age 20 to 24",
] as const;

/* ───────────────────────────── Helpers ───────────────────────────── */
export const isYes = (v: unknown) => v === YES;
export const sec = (ctx: Ctx, id: string): Values => ctx.data[id] ?? {};

/** Completed years on `on` (ISO yyyy-mm-dd). */
export function ageFromDob(dob: unknown, on = new Date().toISOString().slice(0, 10)): number | null {
  if (typeof dob !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(dob)) return null;
  let age = Number(on.slice(0, 4)) - Number(dob.slice(0, 4));
  if (on.slice(5) < dob.slice(5)) age--;
  return age >= 0 && age < 130 ? age : null;
}
const ageText = (dob: unknown) => {
  const a = ageFromDob(dob);
  return a === null ? "" : `${a} years`;
};
export function bmi(heightCm: unknown, weightKg: unknown): string {
  const h = Number(heightCm) / 100;
  const w = Number(weightKg);
  if (!(h > 0.3 && w > 1)) return "";
  const b = w / (h * h);
  const band = b < 18.5 ? "Underweight" : b < 25 ? "Normal" : b < 30 ? "Overweight" : "Obese";
  return `${b.toFixed(1)} (${band})`;
}
/** Premium Waiver Rider on a child lead opens the proposer's health screens. */
export const waiverOn = (ctx: Ctx) => ctx.kind === "CHILD" && isYes(sec(ctx, "plan").waiver);
export const proposerFemale = (ctx: Ctx) => sec(ctx, "personal").gender === "Female";
export function fullName(v: Values): string {
  return [v.firstName, v.middleName, v.lastName].filter((s) => typeof s === "string" && s.trim()).join(" ").trim();
}
/** The person the policy is on: the adult, or the child. */
export function lifeAssuredName(ctx: Ctx): string {
  return ctx.kind === "CHILD" ? String(sec(ctx, "child").fullName ?? "").trim() : fullName(sec(ctx, "personal"));
}

/* ───────────────────────────── Reusable field groups ───────────────────────────── */
const addressFields = (prefix: string, label: string, show?: Field["show"], required = true, when?: string): Item[] => [
  { heading: label, show },
  { key: `${prefix}House`, label: "House no. / Building / Street", type: "upper", required, show, when, wide: true },
  { key: `${prefix}City`, label: "City / Village", type: "upper", required, show, when },
  { key: `${prefix}District`, label: "District", type: "upper", required, show, when },
  { key: `${prefix}State`, label: "State", type: "select", options: STATES, required, show, when, initial: "Gujarat" },
  { key: `${prefix}Pin`, label: "PIN code", type: "pin", required, show, when },
];

const policyRows: Field[] = [
  { key: "policyNo", label: "Policy number", type: "text" },
  { key: "company", label: "Company", type: "upper", initial: "LIC" },
  { key: "plan", label: "Plan name & term", type: "text" },
  { key: "sumAssured", label: "Sum assured (₹)", type: "amount" },
  { key: "startDate", label: "Start date", type: "date" },
  { key: "status", label: "Status", type: "select", options: ["Running", "Lapsed", "Surrendered"] },
];
const POLICY_COLS = ["policyNo", "company", "plan", "sumAssured", "startDate", "status"];

const diseaseRepeater = (show: Field["show"]): Item => ({
  repeat: {
    key: "diseases",
    label: "Diseases",
    addLabel: "Add disease",
    show,
    when: "if Yes",
    min: 1,
    columns: ["name", "since", "medicines", "state", "doctor"],
    fields: [
      { key: "name", label: "Disease", type: "select", options: DISEASES, other: true, required: true },
      { key: "since", label: "Since when (years / months)", type: "text", required: true },
      { key: "medicines", label: "Medicine name(s)", type: "text", wide: true },
      { key: "state", label: "Fully recovered or on treatment?", type: "select", options: ["Fully recovered", "Still on treatment"], required: true },
      { key: "doctor", label: "Doctor / Hospital", type: "upper" },
      { key: "report", label: "Report photo", type: "photo" },
    ],
  },
});

const familyRepeater = (key: string, seed: Repeater["seed"]): Item => ({
  repeat: {
    key,
    label: "Family members",
    addLabel: "Add family member",
    seed,
    columns: ["relation", "name", "gender", "alive", "age", "health", "ageAtDeath", "cause", "year"],
    fields: [
      { key: "relation", label: "Relation", type: "select", options: ["Father", "Mother", "Brother", "Sister", "Spouse", "Son", "Daughter"], required: true },
      { key: "name", label: "Name", type: "upper" },
      { key: "gender", label: "Gender", type: "select", options: GENDERS },
      { key: "alive", label: "Living / Dead", type: "select", options: ["Living", "Dead"], required: true },
      { key: "age", label: "Age", type: "number", show: (r) => r.alive === "Living", when: "if living" },
      { key: "health", label: "Health condition", type: "select", options: ["Good", "Any disease"], show: (r) => r.alive === "Living", when: "if living" },
      { key: "healthDetails", label: "Which disease?", type: "text", show: (r) => r.alive === "Living" && r.health === "Any disease", when: "if any disease", required: true },
      { key: "ageAtDeath", label: "Age at death", type: "number", show: (r) => r.alive === "Dead", when: "if dead" },
      { key: "cause", label: "Cause of death", type: "text", show: (r) => r.alive === "Dead", when: "if dead", required: true },
      { key: "year", label: "Year of death", type: "number", show: (r) => r.alive === "Dead", when: "if dead" },
    ],
  },
});

/* ───────────────────────────── Sections ───────────────────────────── */
const personal: Section = {
  id: "personal",
  short: "Personal",
  title: (c) => (c.kind === "CHILD" ? "Proposer (parent / guardian) details" : "Personal details"),
  items: [
    { key: "photo", label: "Photo", type: "photo" },
    { key: "relationWithChild", label: "Relation with child", type: "select", options: ["Father", "Mother", "Grandfather", "Grandmother", "Legal Guardian"], required: true, show: (_v, c) => c.kind === "CHILD" },
    { key: "prefix", label: "Prefix", type: "select", options: ["Mr", "Mrs", "Ms"], required: true },
    { key: "firstName", label: "First name", type: "upper", required: true },
    { key: "middleName", label: "Middle name", type: "upper" },
    { key: "lastName", label: "Last name", type: "upper", required: true },
    { key: "fatherName", label: "Father's full name", type: "upper", required: true },
    { key: "motherName", label: "Mother's full name", type: "upper", required: true },
    { key: "gender", label: "Gender", type: "select", options: GENDERS, required: true },
    { key: "marital", label: "Marital status", type: "select", options: ["Unmarried", "Married", "Widowed", "Divorced"], required: true },
    { key: "spouseName", label: "Spouse's full name", type: "upper", required: true, show: (v) => v.marital === "Married", when: "if married" },
    { key: "dob", label: "Date of birth", type: "date", required: true },
    { key: "age", label: "Age", type: "text", computed: (v) => ageText(v.dob) },
    { key: "birthPlace", label: "Place / city of birth", type: "upper", required: true },
    { key: "ageProof", label: "Age proof submitted", type: "select", options: ["Birth Certificate", "PAN", "Aadhaar", "Passport", "School Certificate", "Other"] },
    { key: "residential", label: "Residential status", type: "select", options: ["Resident Indian", "NRI"], initial: "Resident Indian" },
    { key: "mobile", label: "Mobile number", type: "phone", required: true },
    { key: "email", label: "Email ID", type: "email" },
    ...addressFields("corr", "Correspondence address"),
    { heading: "Permanent address" },
    { key: "permSame", label: "Same as correspondence address", type: "check", initial: true, wide: true },
    ...addressFields("perm", "", (v) => !v.permSame, true, "if different").filter((i) => !("heading" in i)),
  ],
};

const kyc: Section = {
  id: "kyc",
  short: "KYC",
  title: () => "KYC",
  items: [
    { key: "pan", label: "PAN card number", type: "pan", required: true, placeholder: "ABCDE1234F" },
    { key: "itr", label: "Files income tax return?", type: "yesno" },
    { key: "aadhaar4", label: "Aadhaar – last 4 digits", type: "aadhaar4", hint: "Only the last 4 digits are kept." },
    { key: "addressProof", label: "Address proof submitted", type: "select", options: ["Aadhaar", "Passport", "Voter ID", "Driving Licence", "Other"] },
  ],
};

const occupation: Section = {
  id: "occupation",
  short: "Occupation",
  title: () => "Education & occupation",
  items: [
    { key: "education", label: "Educational qualification", type: "select", options: ["Below 10th", "10th", "12th", "Graduate", "Post Graduate", "Professional", "Other"] },
    { key: "working", label: "Working?", type: "yesno" },
    { key: "jobType", label: "Job type", type: "select", options: ["Salaried (Govt)", "Salaried (Private)", "Business", "Self-employed", "Professional", "Other"], show: (v) => isYes(v.working), when: "if working" },
    { key: "employer", label: "Company / employer name", type: "upper", show: (v) => isYes(v.working), when: "if working" },
    { key: "natureOfWork", label: "Nature of work", type: "text", show: (v) => isYes(v.working), when: "if working", wide: true },
    { key: "tenure", label: "Job tenure (years)", type: "number", show: (v) => isYes(v.working), when: "if working" },
    { key: "income", label: "Annual income (₹ per annum)", type: "amount", required: true, show: (v) => isYes(v.working), when: "if working" },
    { key: "incomeSource", label: "Source of income", type: "select", options: ["Housewife", "Student", "Retired", "Dependent", "Other"], show: (v) => v.working === NO, when: "if not working" },
    { key: "risky", label: "Any risky job or hobby? (driving, mining, adventure sports…)", type: "yesno", wide: true },
    { key: "riskyDetails", label: "Details", type: "textarea", required: true, show: (v) => isYes(v.risky), when: "if Yes", wide: true },
  ],
};

const prevPolicies = (id: string, who: string): Section => ({
  id,
  short: id === "childPolicies" ? "Child's policies" : "Previous policies",
  title: () => `${who} existing / previous policies`,
  items: [
    { key: "has", label: "Any existing policy?", type: "yesno" },
    { repeat: { key: "policies", label: "Policies", addLabel: "Add policy", show: (v) => isYes(v.has), when: "if Yes", min: 1, columns: POLICY_COLS, fields: policyRows } },
    { key: "rejected", label: "Was any policy ever rejected, postponed or given with extra premium?", type: "yesno", wide: true },
    { key: "rejectedDetails", label: "Details", type: "textarea", required: true, show: (v) => isYes(v.rejected), when: "if Yes", wide: true },
  ],
});

const nominees: Section = {
  id: "nominees",
  short: "Nominee",
  title: () => "Nominee",
  show: (c) => c.kind === "ADULT",
  items: [
    {
      repeat: {
        key: "list",
        label: "Nominees",
        addLabel: "Add nominee",
        min: 1,
        seed: () => [{ share: "100" }],
        columns: ["name", "relation", "dob", "share", "appointeeName", "appointeeRelation"],
        fields: [
          { key: "name", label: "Nominee name", type: "upper", required: true },
          { key: "relation", label: "Relation", type: "select", options: ["Spouse", "Son", "Daughter", "Father", "Mother", "Brother", "Sister", "Other"], other: true, required: true },
          { key: "dob", label: "Date of birth", type: "date", required: true },
          { key: "age", label: "Age", type: "text", computed: (r) => ageText(r.dob) },
          { key: "share", label: "Share %", type: "number", required: true },
          { heading: "Appointee (nominee is a minor)", show: (r) => (ageFromDob(r.dob) ?? 99) < 18, when: "if nominee is below 18" },
          { key: "appointeeName", label: "Appointee name", type: "upper", required: true, show: (r) => (ageFromDob(r.dob) ?? 99) < 18, when: "if nominee is below 18" },
          { key: "appointeeAge", label: "Appointee age", type: "number", required: true, show: (r) => (ageFromDob(r.dob) ?? 99) < 18, when: "if nominee is below 18" },
          { key: "appointeeRelation", label: "Relation with nominee", type: "text", required: true, show: (r) => (ageFromDob(r.dob) ?? 99) < 18, when: "if nominee is below 18" },
        ],
      },
    },
  ],
  check: (v) => {
    const rows: Values[] = v.list ?? [];
    const total = rows.reduce((a, r) => a + (Number(r.share) || 0), 0);
    return rows.length && total !== 100 ? [`Nominee shares add up to ${total}% (must be 100%)`] : [];
  },
};

const bank: Section = {
  id: "bank",
  short: "Bank",
  title: () => "Bank details",
  items: [
    { key: "ifsc", label: "IFSC code", type: "ifsc", required: true, hint: "Bank name and branch fill in automatically." },
    { key: "bankName", label: "Bank name", type: "upper", required: true },
    { key: "branch", label: "Branch address", type: "upper", wide: true },
    { key: "account", label: "Account number", type: "account", required: true },
    { key: "account2", label: "Re-enter account number", type: "account", required: true },
    { key: "accType", label: "Account type", type: "select", options: ["Saving", "Current"], initial: "Saving" },
    { key: "cheque", label: "Cancelled cheque / passbook photo", type: "photo" },
  ],
  check: (v) => (v.account && v.account2 && v.account !== v.account2 ? ["Account numbers do not match"] : []),
};

const plan: Section = {
  id: "plan",
  short: "Plan",
  title: () => "Plan details",
  items: [
    { key: "planName", label: "Plan", type: "select", options: PLAN_OPTIONS, other: true, required: true, wide: true },
    { key: "tarunOption", label: "Jeevan Tarun option", type: "select", options: TARUN_OPTIONS, required: true, wide: true, show: (v, c) => c.kind === "CHILD" && String(v.planName ?? "").startsWith("Jeevan Tarun"), when: "Jeevan Tarun only", kinds: ["CHILD"] },
    { key: "term", label: "Policy term (years)", type: "number", required: true },
    { key: "ppt", label: "Premium paying term (years)", type: "number", required: true },
    { key: "sumAssured", label: "Sum assured (₹)", type: "amount", required: true },
    { key: "mode", label: "Premium mode", type: "select", options: MODES, required: true },
    { key: "riders", label: "Riders wanted", type: "multi", options: RIDERS_ADULT, show: (_v, c) => c.kind === "ADULT", wide: true },
    { key: "riders", label: "Riders wanted", type: "multi", options: RIDERS_CHILD, show: (_v, c) => c.kind === "CHILD", wide: true },
    { key: "waiver", label: "Premium Waiver Rider (on the proposer)?", type: "yesno", show: (_v, c) => c.kind === "CHILD", wide: true, hint: "Yes opens the proposer's health, habits and family history screens." },
  ],
};

const healthItems = (heightLabel = "Height (cm)"): Item[] => [
  { key: "height", label: heightLabel, type: "decimal", required: true },
  { key: "weight", label: "Weight (kg)", type: "decimal", required: true },
  { key: "bmi", label: "BMI", type: "text", computed: (v) => bmi(v.height, v.weight) },
];

const health: Section = {
  id: "health",
  short: "Health",
  title: (c) => (c.kind === "CHILD" ? "Proposer's health" : "Health"),
  show: (c) => c.kind === "ADULT" || waiverOn(c),
  blankNote: (k) => (k === "CHILD" ? "Fill only if Premium Waiver Rider = Yes" : null),
  items: [
    ...healthItems(),
    { key: "disease", label: "Any pre-existing disease?", type: "yesno", wide: true },
    diseaseRepeater((v) => isYes(v.disease)),
    { key: "hospital", label: "Hospital admission or operation in the last 5 years?", type: "yesno", wide: true },
    { key: "hospitalDetails", label: "Details", type: "textarea", required: true, show: (v) => isYes(v.hospital), when: "if Yes", wide: true },
  ],
};

const habit = (key: string, label: string): Item[] => [
  { key, label, type: "yesno", wide: true },
  { key: `${key}Qty`, label: "How much (per day / week)", type: "text", required: true, show: (v) => isYes(v[key]), when: "if Yes" },
  { key: `${key}Since`, label: "Since how long", type: "text", required: true, show: (v) => isYes(v[key]), when: "if Yes" },
  { key: `${key}Stopped`, label: "If stopped, how many months ago", type: "text", show: (v) => isYes(v[key]), when: "if Yes" },
];
const habits: Section = {
  id: "habits",
  short: "Habits",
  title: (c) => (c.kind === "CHILD" ? "Proposer's personal habits" : "Personal habits"),
  show: (c) => c.kind === "ADULT" || waiverOn(c),
  blankNote: (k) => (k === "CHILD" ? "Fill only if Premium Waiver Rider = Yes" : null),
  items: [
    ...habit("alcohol", "Alcohol?"),
    ...habit("tobacco", "Tobacco / cigarette / gutkha / paan masala?"),
    { key: "drugs", label: "Any drugs / narcotics?", type: "yesno", wide: true },
    { key: "drugsDetails", label: "Details", type: "textarea", required: true, show: (v) => isYes(v.drugs), when: "if Yes", wide: true },
  ],
};

const familyHistory: Section = {
  id: "familyHistory",
  short: "Family history",
  title: (c) => (c.kind === "CHILD" ? "Proposer's family history" : "Family history"),
  show: (c) => c.kind === "ADULT" || waiverOn(c),
  blankNote: (k) => (k === "CHILD" ? "Fill only if Premium Waiver Rider = Yes" : null),
  items: [
    familyRepeater("members", (c) => [
      { relation: "Father", name: sec(c, "personal").fatherName ?? "", gender: "Male" },
      { relation: "Mother", name: sec(c, "personal").motherName ?? "", gender: "Female" },
    ]),
    { key: "hereditary", label: "Anyone in the family with diabetes, BP, heart disease, cancer, kidney or any hereditary disease?", type: "yesno", wide: true },
    { key: "hereditaryDetails", label: "Disease & relation", type: "textarea", required: true, show: (v) => isYes(v.hereditary), when: "if Yes", wide: true },
  ],
};

const female: Section = {
  id: "female",
  short: "Female",
  title: (c) => (c.kind === "CHILD" ? "Proposer – female details" : "Female customer details"),
  show: (c) => proposerFemale(c) && (c.kind === "ADULT" || waiverOn(c)),
  blankNote: (k) => (k === "CHILD" ? "Only if the proposer is female and Premium Waiver Rider = Yes" : "Female customers only"),
  items: [
    { key: "pregnant", label: "Currently pregnant?", type: "yesno" },
    { key: "lastDelivery", label: "Date of last delivery", type: "date" },
    { key: "husbandName", label: "Husband's name", type: "upper", initial: undefined },
    { key: "husbandOccupation", label: "Husband's occupation", type: "text" },
    { key: "husbandIncome", label: "Husband's annual income (₹)", type: "amount" },
    { key: "husbandPolicy", label: "Husband has an existing policy?", type: "yesno", wide: true },
    { key: "husbandPolicyNo", label: "Policy number", type: "text", show: (v) => isYes(v.husbandPolicy), when: "if Yes" },
    { key: "husbandSA", label: "Sum assured (₹)", type: "amount", show: (v) => isYes(v.husbandPolicy), when: "if Yes" },
    { key: "husbandPlan", label: "Plan", type: "text", show: (v) => isYes(v.husbandPolicy), when: "if Yes" },
  ],
};

const child: Section = {
  id: "child",
  short: "Child",
  title: () => "Child (life assured) details",
  show: (c) => c.kind === "CHILD",
  items: [
    { key: "photo", label: "Child photo", type: "photo" },
    { key: "fullName", label: "Child's full name", type: "upper", required: true, wide: true },
    { key: "gender", label: "Gender", type: "select", options: GENDERS, required: true },
    { key: "dob", label: "Date of birth", type: "date", required: true },
    { key: "age", label: "Age", type: "text", computed: (v) => ageText(v.dob) },
    { key: "birthPlace", label: "Place of birth", type: "upper", required: true },
    { key: "ageProof", label: "Age proof", type: "select", options: ["Birth Certificate", "Other"], initial: "Birth Certificate" },
    { key: "sameAddress", label: "Address same as proposer", type: "check", initial: true, wide: true },
    ...addressFields("addr", "Child's address", (v) => !v.sameAddress, true, "if different from proposer"),
    { key: "studying", label: "Is the child studying?", type: "yesno" },
    { key: "className", label: "Class / course", type: "text", show: (v) => isYes(v.studying), when: "if studying" },
    { key: "school", label: "School name", type: "upper", show: (v) => isYes(v.studying), when: "if studying" },
    { key: "reportCard", label: "Latest report card (photo)", type: "photo", show: (v) => isYes(v.studying), when: "if studying" },
  ],
};

const familyInsurance: Section = {
  id: "familyInsurance",
  short: "Family insurance",
  title: () => "Family insurance",
  show: (c) => c.kind === "CHILD",
  items: [
    {
      repeat: {
        key: "members",
        label: "Existing policies on family members",
        addLabel: "Add family policy",
        columns: ["relation", "policyNo", "totalSA"],
        fields: [
          { key: "relation", label: "Relation", type: "select", options: ["Father", "Mother", "Brother", "Sister"], required: true },
          { key: "policyNo", label: "Policy number", type: "text" },
          { key: "totalSA", label: "Total sum assured (₹)", type: "amount" },
        ],
      },
    },
    { key: "equal", label: "Are all children insured equally?", type: "yesno", wide: true },
    { key: "equalReason", label: "Reason", type: "textarea", required: true, show: (v) => v.equal === NO, when: "if No", wide: true },
    { key: "sameTime", label: "Is a policy being taken at the same time for siblings or parents?", type: "yesno", wide: true },
    { key: "sameTimeDetails", label: "Details", type: "textarea", required: true, show: (v) => isYes(v.sameTime), when: "if Yes", wide: true },
  ],
};

const childHealth: Section = {
  id: "childHealth",
  short: "Child's health",
  title: () => "Child's health",
  show: (c) => c.kind === "CHILD",
  items: [
    ...healthItems(),
    { key: "disease", label: "Any disease / illness?", type: "yesno", wide: true },
    diseaseRepeater((v) => isYes(v.disease)),
    { key: "hospital", label: "Hospital admission or operation ever?", type: "yesno", wide: true },
    { key: "hospitalDetails", label: "Details", type: "textarea", required: true, show: (v) => isYes(v.hospital), when: "if Yes", wide: true },
    { key: "absent", label: "Absent from school due to illness in the last 5 years?", type: "yesno", wide: true },
    { key: "absentDetails", label: "Details", type: "textarea", required: true, show: (v) => isYes(v.absent), when: "if Yes", wide: true },
  ],
};

const childFamily: Section = {
  id: "childFamily",
  short: "Child's family",
  title: () => "Child's family history",
  show: (c) => c.kind === "CHILD",
  items: [
    familyRepeater("members", (c) => {
      const p = sec(c, "personal");
      const name = fullName(p);
      return [
        { relation: "Father", gender: "Male", name: p.relationWithChild === "Father" ? name : "" },
        { relation: "Mother", gender: "Female", name: p.relationWithChild === "Mother" ? name : "" },
      ];
    }),
  ],
};

const signature: Section = {
  id: "signature",
  short: "Signature",
  title: (c) => (c.kind === "CHILD" ? "Proposer's signature & declaration" : "Signature & declaration"),
  items: [
    { key: "sign", label: "Signature", type: "signature", wide: true },
    { key: "witnessName", label: "Witness name", type: "upper" },
    { key: "witnessOccupation", label: "Witness occupation", type: "text" },
    { key: "witnessAddress", label: "Witness address", type: "upper", wide: true },
    { key: "place", label: "Place", type: "upper", required: true },
    { key: "date", label: "Date", type: "date", required: true, initial: "__today__" },
  ],
};

const ADULT_ORDER = [personal, kyc, occupation, prevPolicies("prevPolicies", "Your"), nominees, bank, plan, health, habits, familyHistory, female, signature];
const CHILD_ORDER = [
  personal,
  kyc,
  occupation,
  prevPolicies("prevPolicies", "Proposer's"),
  bank,
  child,
  prevPolicies("childPolicies", "Child's"),
  familyInsurance,
  plan,
  childHealth,
  health,
  habits,
  familyHistory,
  female,
  childFamily,
  signature,
];

export function allSections(kind: LeadKind): Section[] {
  return kind === "CHILD" ? CHILD_ORDER : ADULT_ORDER;
}
/** Sections that apply to this lead right now. */
export function sectionsFor(ctx: Ctx): Section[] {
  return allSections(ctx.kind).filter((s) => !s.show || s.show(ctx));
}

export const isField = (i: Item): i is Field => "key" in i;
export const isRepeat = (i: Item): i is { repeat: Repeater } => "repeat" in i;
export const isHeading = (i: Item): i is { heading: string; show?: Field["show"] } => "heading" in i;

/** Visible items of a section (or repeater row). */
export function visibleItems(items: Item[], v: Values, ctx: Ctx): Item[] {
  return items.filter((i) => {
    if (isRepeat(i)) return !i.repeat.show || i.repeat.show(v, ctx);
    if (isHeading(i)) return !!i.heading && (!i.show || i.show(v, ctx));
    return !i.show || i.show(v, ctx);
  });
}

export function isEmpty(v: unknown): boolean {
  if (v === undefined || v === null) return true;
  if (typeof v === "string") return v.trim() === "";
  if (Array.isArray(v)) return v.length === 0;
  if (typeof v === "object") return !(v as { path?: string }).path;
  return false;
}

/** Format checks for typed fields (only when filled). */
export function formatError(f: Field, value: unknown): string | null {
  if (isEmpty(value)) return null;
  const s = String(value).trim();
  switch (f.type) {
    case "phone":
      return /^[6-9]\d{9}$/.test(s) ? null : "Enter a 10-digit mobile number";
    case "pin":
      return /^[1-9]\d{5}$/.test(s) ? null : "Enter a 6-digit PIN code";
    case "pan":
      return /^[A-Z]{5}\d{4}[A-Z]$/.test(s) ? null : "PAN format: ABCDE1234F";
    case "ifsc":
      return /^[A-Z]{4}0[A-Z0-9]{6}$/.test(s) ? null : "IFSC format: ABCD0123456";
    case "email":
      return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) ? null : "Enter a valid email";
    case "aadhaar4":
      return /^\d{4}$/.test(s) ? null : "Enter the last 4 digits";
    case "account":
      return /^\d{6,18}$/.test(s) ? null : "Enter 6–18 digits";
    default:
      return null;
  }
}

export interface Problem {
  section: string;
  label: string;
}

/** Everything that blocks "Completed": empty required fields, unanswered Yes/No, bad formats, section checks. */
export function problems(ctx: Ctx): Problem[] {
  const out: Problem[] = [];
  const scan = (items: Item[], v: Values, sectionId: string, prefix: string) => {
    for (const i of visibleItems(items, v, ctx)) {
      if (isHeading(i)) continue;
      if (isRepeat(i)) {
        const rows: Values[] = v[i.repeat.key] ?? [];
        if ((i.repeat.min ?? 0) > rows.length) out.push({ section: sectionId, label: `${prefix}${i.repeat.label}: add at least one` });
        rows.forEach((r, n) => scan(i.repeat.fields, r, sectionId, `${prefix}${i.repeat.label} #${n + 1} – `));
        continue;
      }
      if (i.computed || i.type === "check") continue;
      const val = v[i.key];
      if ((i.required || i.type === "yesno") && isEmpty(val)) out.push({ section: sectionId, label: `${prefix}${i.label}` });
      else if (i.other && val === "Other" && isEmpty(v[`${i.key}Other`])) out.push({ section: sectionId, label: `${prefix}${i.label} (other)` });
      else {
        const e = formatError(i, val);
        if (e) out.push({ section: sectionId, label: `${prefix}${i.label}: ${e}` });
      }
    }
  };
  for (const s of sectionsFor(ctx)) {
    const v = sec(ctx, s.id);
    scan(s.items, v, s.id, "");
    for (const msg of s.check?.(v, ctx) ?? []) out.push({ section: s.id, label: msg });
  }
  return out;
}

/** Name and mobile copied to the leads row for search. */
export function summaryOf(ctx: Ctx): { display_name: string; mobile: string | null } {
  const name = lifeAssuredName(ctx) || fullName(sec(ctx, "personal"));
  const m = String(sec(ctx, "personal").mobile ?? "").trim();
  return { display_name: name.slice(0, 200), mobile: /^\d{10}$/.test(m) ? m : null };
}

/** Initial values for new rows / sections (today's date, defaults). */
export function initialValues(items: Item[], today: string): Values {
  const v: Values = {};
  for (const i of items) {
    if (isField(i) && i.initial !== undefined) v[i.key] = i.initial === "__today__" ? today : i.initial;
  }
  return v;
}
