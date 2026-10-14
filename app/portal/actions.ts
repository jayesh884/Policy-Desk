"use server";

import { createHash } from "node:crypto";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createCustomerSession, destroyCustomerSession, getCustomerSession } from "@/lib/auth/customer-session";
import { createServiceClient } from "@/lib/supabase/service";
import { clientIpHash, rateLimit } from "@/lib/services/rate-limit";
import { writeCustomerAudit } from "@/lib/services/audit";
import { nextFupMonth, normalizePolicyNumber } from "@/lib/utils/normalize";
import type { PortalErrorKey, PortalRequestErrorKey } from "@/lib/i18n/portal";
import { revalidatePath } from "next/cache";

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
  if (!allowed) return { error: "errTooMany" };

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

const requestSchema = z.object({
  policyId: z.string().uuid(),
  paymentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).or(z.literal("")).optional(),
  note: z.string().trim().max(300).optional(),
});

/**
 * Customer reports a paid installment. Creates a PENDING request for the agent;
 * the policy itself is only changed when the agent approves it.
 */
export async function submitFupRequestAction(input: {
  policyId: string;
  paymentDate?: string;
  note?: string;
}): Promise<{ ok: true } | { ok: false; error: PortalRequestErrorKey }> {
  const session = await getCustomerSession();
  if (!session) return { ok: false, error: "errGeneric" };
  const parsed = requestSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "errGeneric" };
  if (!(await rateLimit(`portal-fup:customer:${session.customerId}`, 10, 86400))) return { ok: false, error: "errTooMany" };

  const svc = createServiceClient();
  const { data: p } = await svc
    .from("policies")
    .select("id, customer_id, first_unpaid_premium, payment_mode")
    .eq("id", parsed.data.policyId)
    .eq("customer_id", session.customerId) // only the customer's own policy
    .maybeSingle();
  if (!p) return { ok: false, error: "errGeneric" };
  // The new F.U.P. is computed on the server from the payment mode — never taken from the client.
  const to = nextFupMonth(p.first_unpaid_premium, p.payment_mode);
  if (!p.first_unpaid_premium || !to) return { ok: false, error: "errCannotUpdate" };

  const { error } = await svc.from("fup_update_requests").insert({
    policy_id: p.id,
    customer_id: session.customerId,
    from_fup: p.first_unpaid_premium,
    to_fup: to,
    payment_date: parsed.data.paymentDate || null,
    note: parsed.data.note || null,
  });
  if (error) return { ok: false, error: error.code === "23505" ? "errAlreadyPending" : "errGeneric" };

  await writeCustomerAudit(session.customerId, "portal.fup_reported", { policy_id: p.id, from: p.first_unpaid_premium, to });
  revalidatePath("/portal/policies");
  return { ok: true };
}
