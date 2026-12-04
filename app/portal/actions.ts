"use server";

import { createHash } from "node:crypto";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createCustomerSession, destroyCustomerSession, getCustomerSession } from "@/lib/auth/customer-session";
import { createServiceClient } from "@/lib/supabase/service";
import { clientIpHash, rateLimit } from "@/lib/services/rate-limit";
import { writeCustomerAudit } from "@/lib/services/audit";
import { nextFupMonth, normalizeMobile, normalizePolicyNumber } from "@/lib/utils/normalize";
import type { PortalErrorKey, PortalRequestErrorKey } from "@/lib/i18n/portal";
import { revalidatePath } from "next/cache";
import { addMonths, currentMonthIso } from "@/lib/utils/format";
import { hasPremiumDue } from "@/lib/utils/policy-status";

export type PortalState = { error?: PortalErrorKey };

const schema = z.object({
  policy_number: z.string().trim(),
  date_of_birth: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/),
});

const hashKey = (v: string) => createHash("sha256").update(v).digest("hex").slice(0, 32);

/**
 * Customer sign-in with policy number + date of birth (no OTP, by the agent's choice).
 * Protections: strict per-IP and per-policy rate limits, only customers the agent has
 * enabled can sign in, the same message for every failure, server-side sessions.
 */
export async function customerLoginAction(_prev: PortalState, formData: FormData): Promise<PortalState> {
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "errDob" };
  const policyNumber = normalizePolicyNumber(parsed.data.policy_number);
  if (!policyNumber) return { error: "errPolicy" };

  const ip = await clientIpHash();
  const allowed =
    (await rateLimit(`portal-login:ip:${ip}`, 10, 900)) && (await rateLimit(`portal-login:policy:${hashKey(policyNumber)}`, 5, 900));
  if (!allowed) {
    await writeCustomerAudit(null, "portal.login_blocked", { reason: "rate_limited" });
    return { error: "errTooMany" };
  }

  const svc = createServiceClient();
  const { data: rows } = await svc
    .from("policies")
    .select("customer_id, customers!inner(id, date_of_birth, portal_enabled, is_active)")
    .eq("policy_number", policyNumber);

  type C = { id: string; date_of_birth: string | null; portal_enabled: boolean; is_active: boolean };
  const match = (rows ?? [])
    .map((r) => r.customers as unknown as C)
    .find((c) => c && c.date_of_birth === parsed.data.date_of_birth && c.portal_enabled && c.is_active);

  if (!match) {
    await writeCustomerAudit(null, "portal.login_failed", { reason: "no_match" });
    return { error: "errNoMatch" };
  }

  await createCustomerSession(match.id);
  await writeCustomerAudit(match.id, "portal.login", {});
  redirect("/portal/policies");
}

export async function portalLogoutAction() {
  const session = await getCustomerSession();
  await destroyCustomerSession();
  if (session) await writeCustomerAudit(session.customerId, "portal.logout", {});
  redirect("/portal");
}

export type ContactErrorKey = "errMobile" | "errEmail" | "errNothing" | "errTooMany" | "errGeneric";

/**
 * Customer updates their own mobile number / email. Written straight to the agent's
 * customer record (so reminders go to the new number), with field history and an audit entry.
 * A value can be added or changed but not removed from the portal.
 */
export async function updateContactAction(input: {
  mobile: string;
  email: string;
  address?: string;
}): Promise<{ ok: true; mobile: string | null; email: string | null; address: string | null } | { ok: false; error: ContactErrorKey }> {
  const session = await getCustomerSession();
  if (!session) return { ok: false, error: "errGeneric" };

  const mobileRaw = String(input.mobile ?? "").trim();
  const emailRaw = String(input.email ?? "").trim().toLowerCase();
  const mobile = mobileRaw ? normalizeMobile(mobileRaw) : null;
  if (mobileRaw && !mobile) return { ok: false, error: "errMobile" };
  if (emailRaw && (emailRaw.length > 254 || !z.string().email().safeParse(emailRaw).success)) return { ok: false, error: "errEmail" };
  const email = emailRaw || null;
  const address = String(input.address ?? "").replace(/\s+/g, " ").trim().slice(0, 500) || null;

  const svc = createServiceClient();
  const { data: before } = await svc.from("customers").select("mobile_number, email, address").eq("id", session.customerId).maybeSingle();
  if (!before) return { ok: false, error: "errGeneric" };

  const changes: Record<string, { old: string | null; new: string }> = {};
  if (mobile && mobile !== before.mobile_number) changes.mobile_number = { old: before.mobile_number, new: mobile };
  if (email && email !== before.email) changes.email = { old: before.email, new: email };
  if (address && address !== before.address) changes.address = { old: before.address, new: address };
  if (!Object.keys(changes).length) return { ok: false, error: "errNothing" };
  if (!(await rateLimit(`portal-contact:customer:${session.customerId}`, 10, 86400))) return { ok: false, error: "errTooMany" };

  const { error } = await svc
    .from("customers")
    .update(Object.fromEntries(Object.entries(changes).map(([k, c]) => [k, c.new])))
    .eq("id", session.customerId);
  if (error) return { ok: false, error: "errGeneric" };

  const { data: pols } = await svc.from("policies").select("id").eq("customer_id", session.customerId);
  const rows = (pols ?? []).flatMap((p) =>
    Object.entries(changes).map(([k, c]) => ({
      policy_id: p.id,
      customer_id: session.customerId,
      field_name: `customer.${k}`,
      previous_value: c.old,
      new_value: c.new,
      updated_by: null,
      update_reason: "Updated by the customer in the policy portal",
    })),
  );
  if (rows.length) await svc.from("policy_update_history").insert(rows);
  await writeCustomerAudit(session.customerId, "portal.contact_updated", { changes });

  revalidatePath("/portal/policies");
  return {
    ok: true,
    mobile: changes.mobile_number?.new ?? before.mobile_number,
    email: changes.email?.new ?? before.email,
    address: changes.address?.new ?? before.address,
  };
}

const requestSchema = z.object({
  policyId: z.string().uuid(),
  paymentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).or(z.literal("")).optional(),
  note: z.string().trim().max(300).optional(),
});

/**
 * Customer marks an installment as paid. The F.U.P. moves forward by one installment at once
 * (status APPLIED, with history); the agent sees it on the dashboard and can move it back.
 * Only an installment that is due (or at most 3 months ahead) can be marked.
 */
export async function submitFupRequestAction(input: {
  policyId: string;
  paymentDate?: string;
  note?: string;
}): Promise<{ ok: true; to: string } | { ok: false; error: PortalRequestErrorKey }> {
  const session = await getCustomerSession();
  if (!session) return { ok: false, error: "errGeneric" };
  const parsed = requestSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "errGeneric" };
  if (!(await rateLimit(`portal-fup:customer:${session.customerId}`, 10, 86400))) return { ok: false, error: "errTooMany" };

  const svc = createServiceClient();
  const { data: p } = await svc
    .from("policies")
    .select("id, customer_id, policy_number, first_unpaid_premium, payment_mode, date_of_commencement, premium_paying_term, maturity_date, policy_status, manual_status")
    .eq("id", parsed.data.policyId)
    .eq("customer_id", session.customerId) // only the customer's own policy
    .maybeSingle();
  if (!p) return { ok: false, error: "errGeneric" };
  // All premiums paid / matured / marked: nothing to report.
  if (!hasPremiumDue(p)) return { ok: false, error: "errCannotUpdate" };
  // The new F.U.P. is computed on the server from the payment mode — never taken from the client.
  const from = p.first_unpaid_premium as string | null;
  const to = nextFupMonth(from, p.payment_mode);
  if (!from || !to) return { ok: false, error: "errCannotUpdate" };
  if (from > addMonths(currentMonthIso(), 3)) return { ok: false, error: "errTooEarly" };

  // Optimistic: only moves if the F.U.P. is still the one the customer saw.
  const { data: moved, error } = await svc
    .from("policies")
    .update({ first_unpaid_premium: to, first_unpaid_premium_source: "Marked paid by the customer on the portal" })
    .eq("id", p.id)
    .eq("first_unpaid_premium", from)
    .select("id");
  if (error) return { ok: false, error: "errGeneric" };
  if (!moved?.length) return { ok: false, error: "errAlreadyUpdated" };

  const paid = parsed.data.paymentDate ? ` (paid ${parsed.data.paymentDate.split("-").reverse().join("/")})` : "";
  const note = parsed.data.note ? ` — ${parsed.data.note}` : "";
  await Promise.all([
    svc.from("fup_update_requests").insert({
      policy_id: p.id,
      customer_id: session.customerId,
      from_fup: from,
      to_fup: to,
      payment_date: parsed.data.paymentDate || null,
      note: parsed.data.note || null,
      status: "APPLIED",
    }),
    svc.from("policy_update_history").insert({
      policy_id: p.id,
      customer_id: session.customerId,
      field_name: "policy.first_unpaid_premium",
      previous_value: from,
      new_value: to,
      updated_by: null,
      update_reason: `Customer marked premium paid on the portal${paid}${note}`,
    }),
  ]);
  await writeCustomerAudit(session.customerId, "portal.fup_marked_paid", { policy_id: p.id, policy_number: p.policy_number, from, to });

  revalidatePath("/portal/policies");
  revalidatePath("/dashboard");
  revalidatePath("/fup-requests");
  revalidatePath(`/policies/${p.id}`);
  return { ok: true, to };
}
