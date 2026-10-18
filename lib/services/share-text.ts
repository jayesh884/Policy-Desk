import { formatDate, formatINR, formatMonth } from "@/lib/utils/format";
import { dueDateFromFup } from "@/lib/utils/normalize";
import { AGENT, formatPhone } from "@/lib/agent-profile";
import { MANUAL_STATUSES } from "@/lib/utils/policy-status";

const SIGNATURE = ["", `— *${AGENT.name}*, ${AGENT.designation}`, `${AGENT.phones.map(formatPhone).join(" / ")}`, AGENT.email];

export interface SharePolicy {
  policy_number: string;
  policyholder_name: string;
  plan_term_premium_term: string | null;
  sum_assured: number | null;
  premium_amount: number | null;
  payment_mode: string | null;
  date_of_commencement: string | null;
  first_unpaid_premium: string | null;
  maturity_date: string | null;
  policy_status: string | null;
  plan_number?: string | null;
  premium_paying_term?: number | null;
  manual_status?: string | null;
  nominee_name?: string | null;
  nominee_relation?: string | null;
}

export interface ShareCustomer {
  full_name: string;
  date_of_birth: string | null;
  mobile_number: string | null;
  email: string | null;
  address: string | null;
}

function policyLines(p: SharePolicy, index?: number): string[] {
  const head = index !== undefined ? `${index}. ` : "";
  const pad = index !== undefined ? "   " : "";
  const due = dueDateFromFup(p.first_unpaid_premium, p.date_of_commencement);
  const fup = p.manual_status
    ? `${MANUAL_STATUSES[p.manual_status]?.label ?? "Closed"} (no premium due)`
    : p.policy_status === "No premium due" && !p.first_unpaid_premium
      ? "No premium due"
      : `${formatMonth(p.first_unpaid_premium)}${due ? ` (due ${formatDate(due)})` : ""}`;
  return [
    `${head}*Policy No: ${p.policy_number}*`,
    `${pad}Name: ${p.policyholder_name}`,
    `${pad}Plan/T/PT: ${p.plan_term_premium_term ?? "—"} · Mode: ${p.payment_mode ?? "—"}`,
    `${pad}Premium: ${formatINR(p.premium_amount)} · Sum Assured: ${formatINR(p.sum_assured, true)}`,
    `${pad}D.O.C.: ${formatDate(p.date_of_commencement)} · Maturity: ${formatDate(p.maturity_date)}`,
    `${pad}F.U.P.: ${fup}`,
  ];
}

/** WhatsApp-friendly text (*bold* markup) for a customer and all their policies. */
export function customerShareText(c: ShareCustomer, policies: SharePolicy[]): string {
  const lines = [
    "*Customer details*",
    `Name: ${c.full_name}`,
    `DOB: ${formatDate(c.date_of_birth)}`,
    ...(c.mobile_number ? [`Mobile: ${c.mobile_number}`] : []),
    ...(c.email ? [`Email: ${c.email}`] : []),
    ...(c.address ? [`Address: ${c.address}`] : []),
    "",
    `*Policies (${policies.length})*`,
  ];
  policies.forEach((p, i) => {
    lines.push(...policyLines(p, i + 1));
    if (i < policies.length - 1) lines.push("");
  });
  lines.push(...SIGNATURE);
  return lines.join("\n");
}

/** WhatsApp-friendly text for a single policy. */
export function policyShareText(p: SharePolicy): string {
  return [...policyLines(p), ...SIGNATURE].join("\n");
}

export interface ReminderPolicy {
  policy_number: string;
  policyholder_name: string;
  premium_amount: number | null;
  payment_mode: string | null;
  date_of_commencement: string | null;
  first_unpaid_premium: string | null;
  due_list_installments?: number | null;
  due_list_total_premium?: number | null;
}

/**
 * Premium reminder for WhatsApp; wording changes when the premium is already overdue
 * and for follow-ups (2nd, 3rd … reminder for the same F.U.P.).
 */
export function reminderText(p: ReminderPolicy, currentMonth: string, nth = 1): string {
  const due = dueDateFromFup(p.first_unpaid_premium, p.date_of_commencement);
  const overdue = !!p.first_unpaid_premium && p.first_unpaid_premium < currentMonth;
  const lines = [
    `Namaste ${p.policyholder_name} ji 🙏`,
    "",
    ...(nth > 1 ? ["This is a gentle follow-up on my earlier message."] : []),
    overdue
      ? "Your LIC premium is *overdue*. Please pay it at the earliest to keep your policy active and avoid late fees."
      : "This is a friendly reminder that your LIC premium is due.",
    "",
    `*Policy No:* ${p.policy_number}`,
    `*Premium:* ${formatINR(p.premium_amount)}${p.payment_mode ? ` (${p.payment_mode})` : ""}`,
    `*Due date:* ${formatDate(due)}${p.first_unpaid_premium ? ` (F.U.P. ${formatMonth(p.first_unpaid_premium)})` : ""}`,
  ];
  if (p.due_list_installments && p.due_list_installments > 1) {
    lines.push(`*Total due:* ${p.due_list_installments} installments · ${formatINR(p.due_list_total_premium ?? null)}`);
  }
  lines.push("", "You can pay at any LIC branch, online at licindia.in, or contact me and I will help you.", "If already paid, please ignore this message. Thank you!");
  lines.push(...SIGNATURE);
  return lines.join("\n");
}

/** 1st, 2nd, 3rd, 4th … 11th, 12th, 13th, 21st … */
function ordinal(n: number): string {
  const t = n % 100;
  if (t >= 11 && t <= 13) return `${n}th`;
  return `${n}${["th", "st", "nd", "rd"][n % 10] ?? "th"}`;
}

/** Birthday greeting for WhatsApp. */
export function birthdayText(name: string, turning: number): string {
  return [
    `Happy Birthday ${name} ji! 🎂🎉`,
    "",
    `Wishing you a very happy ${ordinal(turning)} birthday and a year full of good health, happiness and prosperity.`,
    "Thank you for trusting me with your family's protection. 🙏",
    ...SIGNATURE,
  ].join("\n");
}

/** Survival benefit / maturity information message for WhatsApp. */
export function benefitText(b: { kind: "sb" | "maturity"; name: string; policy_number: string; date: string; amount: number | null }): string {
  const what = b.kind === "sb" ? "survival benefit" : "maturity amount";
  const amt = b.amount !== null && b.amount > 0 ? ` of approx. *${formatINR(b.amount, true)}*` : "";
  return [
    `Namaste ${b.name} ji 🙏`,
    "",
    `Good news! The ${what}${amt} on your LIC policy *${b.policy_number}* is due on *${formatDate(b.date)}*.`,
    "Please keep your bank account (NEFT) and KYC details updated with LIC so the payment reaches you on time. I will help you with any documents needed.",
    ...SIGNATURE,
  ].join("\n");
}

/** wa.me link; targets the customer's number when known (India +91). */
export function whatsappLink(text: string, mobile?: string | null): string {
  const to = mobile && /^[6-9]\d{9}$/.test(mobile) ? `91${mobile}` : "";
  return `https://wa.me/${to}?text=${encodeURIComponent(text)}`;
}
