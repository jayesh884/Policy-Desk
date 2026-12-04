import { formatDate, formatINR, formatMonth } from "@/lib/utils/format";
import type { PolicyValues } from "@/lib/policy-values";
import { dueDateFromFup } from "@/lib/utils/normalize";
import { AGENT, formatPhone } from "@/lib/agent-profile";
import { MANUAL_STATUSES, policyStatus } from "@/lib/utils/policy-status";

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
  /** Maturity / bonus / surrender / loan values to print (PDF only). */
  values?: PolicyValues;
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
    : (p.policy_status === "No premium due" && !p.first_unpaid_premium) || policyStatus(p).code === "FULLY_PAID"
      ? "All premiums paid (no premium due)"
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

// Premium / birthday / benefit WhatsApp messages: see lib/messages/templates.ts (editable per language).

/** wa.me link; targets the customer's number when known (India +91). */
export function whatsappLink(text: string, mobile?: string | null): string {
  const to = mobile && /^[6-9]\d{9}$/.test(mobile) ? `91${mobile}` : "";
  return `https://wa.me/${to}?text=${encodeURIComponent(text)}`;
}
