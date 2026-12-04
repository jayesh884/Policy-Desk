import type { CustomerInput } from "@/lib/validations/customer";
import type { PolicyInput } from "@/lib/validations/policy";
import { ageFromDob, fullName, lifeAssuredName, sec, type Ctx, type Values } from "./schema";

const MODE: Record<string, string> = { Yearly: "Yearly", "Half-Yearly": "Half-Yearly", Quarterly: "Quarterly", "Monthly (NACH)": "Monthly", Single: "Single" };

function addressOf(v: Values, prefix: string): string {
  return [v[`${prefix}House`], v[`${prefix}City`], v[`${prefix}District`], v[`${prefix}State`], v[`${prefix}Pin`]]
    .filter((s) => typeof s === "string" && s.trim())
    .join(", ");
}

/** "Jeevan Labh (736)" → "736". */
function planNumber(planName: unknown): string | null {
  const m = /\((\d{3})\)$/.exec(String(planName ?? ""));
  return m ? m[1] : null;
}

const num = (v: unknown) => (v === undefined || v === null || String(v).trim() === "" ? null : Number(v));

/**
 * Inputs for createCustomerWithPolicyAction from a lead, plus the policy columns that action
 * does not set (height, weight, nominee). The customer is the life assured.
 */
export function leadToPolicy(
  ctx: Ctx,
  input: { policy_number: string; agency_code: string; date_of_commencement: string; premium_amount: string },
): { customer: CustomerInput; policy: PolicyInput; extra: Record<string, unknown> } {
  const p = sec(ctx, "personal");
  const plan = sec(ctx, "plan");
  const isChild = ctx.kind === "CHILD";
  const c = sec(ctx, "child");
  const corr = addressOf(p, "corr");
  const name = lifeAssuredName(ctx) || fullName(p);

  const planNo = planNumber(plan.planName);
  const term = num(plan.term);
  const ppt = num(plan.ppt);
  const planTerm = planNo && term ? `${planNo}/${term}${ppt ? `/${ppt}` : ""}` : "";

  const health = isChild ? sec(ctx, "childHealth") : sec(ctx, "health");
  const nominee = isChild ? null : ((sec(ctx, "nominees").list ?? []) as Values[])[0];
  const nomineeAge = nominee ? ageFromDob(nominee.dob) : null;

  return {
    customer: {
      full_name: name,
      date_of_birth: String((isChild ? c.dob : p.dob) ?? ""),
      mobile_number: String(p.mobile ?? ""),
      email: String(p.email ?? ""),
      address: isChild && !c.sameAddress ? addressOf(c, "addr") : corr,
      is_active: true,
    },
    policy: {
      agency_code: input.agency_code,
      policy_number: input.policy_number,
      policyholder_name: name,
      sum_assured: plan.sumAssured ?? "",
      plan_term_premium_term: planTerm,
      date_of_commencement: input.date_of_commencement,
      payment_mode: MODE[String(plan.mode ?? "")] ?? "",
      premium_amount: input.premium_amount,
      fup_month: "",
      reason: "Converted from a lead",
    },
    extra: Object.fromEntries(
      Object.entries({
        height_cm: num(health.height),
        weight_kg: num(health.weight),
        nominee_name: nominee?.name ? String(nominee.name).slice(0, 150) : null,
        nominee_relation: nominee?.relation ? String(nominee.relation === "Other" ? nominee.relationOther ?? "" : nominee.relation).slice(0, 60) || null : null,
        nominee_age: nomineeAge,
      }).filter(([, v]) => v !== null && v !== undefined && !(typeof v === "number" && !Number.isFinite(v))),
    ),
  };
}
