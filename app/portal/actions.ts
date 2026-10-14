"use server";

import { createHash, randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { z } from "zod";
import {
  OTP_MAX_ATTEMPTS,
  OTP_MINUTES,
  clearChallengeCookie,
  createCustomerSession,
  destroyCustomerSession,
  generateOtp,
  getCustomerSession,
  hashOtp,
  otpMatches,
  readChallengeCookie,
  setChallengeCookie,
} from "@/lib/auth/customer-session";
import { createServiceClient } from "@/lib/supabase/service";
import { clientIpHash, rateLimit } from "@/lib/services/rate-limit";
import { sendOtpEmail } from "@/lib/services/mailer";
import { writeCustomerAudit } from "@/lib/services/audit";
import { normalizePolicyNumber } from "@/lib/utils/normalize";

export type PortalState = { error?: string };

const startSchema = z.object({
  policy_number: z.string().trim(),
  date_of_birth: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, "Enter your date of birth"),
});

const hashKey = (v: string) => createHash("sha256").update(v).digest("hex").slice(0, 32);

/**
 * Step 1: policy number + DOB. The response never reveals whether the
 * details matched; a code is emailed only to the address the agent verified.
 */
export async function startVerificationAction(_prev: PortalState, formData: FormData): Promise<PortalState> {
  const parsed = startSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const policyNumber = normalizePolicyNumber(parsed.data.policy_number);
  if (!policyNumber) return { error: "Enter your policy number (digits only)." };

  const ip = await clientIpHash();
  const allowed =
    (await rateLimit(`portal-start:ip:${ip}`, 10, 900)) && (await rateLimit(`portal-start:policy:${hashKey(policyNumber)}`, 5, 900));
  if (!allowed) return { error: "Too many attempts. Please wait 15 minutes and try again." };

  const svc = createServiceClient();
  const { data: rows } = await svc
    .from("policies")
    .select("customer_id, customers!inner(id, full_name, date_of_birth, email, portal_enabled, is_active)")
    .eq("policy_number", policyNumber);

  type C = { id: string; full_name: string; date_of_birth: string | null; email: string | null; portal_enabled: boolean; is_active: boolean };
  const match = (rows ?? [])
    .map((r) => r.customers as unknown as C)
    .find((c) => c && c.date_of_birth === parsed.data.date_of_birth && c.portal_enabled && c.is_active && c.email);

  const challengeId = randomUUID();
  const code = generateOtp();
  const expires = new Date(Date.now() + OTP_MINUTES * 60_000).toISOString();

  let send = false;
  if (match) {
    // At most 3 codes per customer per 15 minutes.
    send = await rateLimit(`portal-otp:customer:${match.id}`, 3, 900);
  }

  const { error } = await svc.from("customer_otp_challenges").insert({
    id: challengeId,
    customer_id: match && send ? match.id : null,
    code_hash: match && send ? hashOtp(challengeId, code) : null,
    expires_at: expires,
  });
  if (error) return { error: "Something went wrong. Please try again." };

  if (match && send) {
    try {
      await sendOtpEmail(match.email!, match.full_name, code, OTP_MINUTES);
      await writeCustomerAudit(match.id, "portal.otp_sent", {});
    } catch (e) {
      console.error("OTP email failed", (e as Error).message);
      await writeCustomerAudit(match.id, "portal.otp_failed", { reason: "smtp_error" });
    }
  } else {
    await writeCustomerAudit(null, "portal.login_failed", { reason: match ? "otp_throttled" : "no_match" });
  }

  await setChallengeCookie(challengeId);
  redirect("/portal/verify");
}

/** Step 2: verify the emailed code and start a server-side session. */
export async function verifyOtpAction(_prev: PortalState, formData: FormData): Promise<PortalState> {
  const code = String(formData.get("code") ?? "").replace(/\s/g, "");
  if (!/^\d{6}$/.test(code)) return { error: "Enter the 6-digit code." };

  const challengeId = await readChallengeCookie();
  if (!challengeId) return { error: "Your verification has expired. Please start again." };

  const ip = await clientIpHash();
  if (!(await rateLimit(`portal-verify:ip:${ip}`, 20, 900))) return { error: "Too many attempts. Please wait 15 minutes." };

  const svc = createServiceClient();
  const { data: ch } = await svc
    .from("customer_otp_challenges")
    .select("id, customer_id, code_hash, expires_at, attempts, consumed_at")
    .eq("id", challengeId)
    .maybeSingle();

  const invalid = { error: "The code is incorrect or has expired." };
  if (!ch || ch.consumed_at || new Date(ch.expires_at) <= new Date() || ch.attempts >= OTP_MAX_ATTEMPTS) {
    return { error: "This code has expired or too many attempts were made. Please start again." };
  }

  // Count the attempt first (optimistic lock on the attempts value).
  const { data: bumped } = await svc
    .from("customer_otp_challenges")
    .update({ attempts: ch.attempts + 1 })
    .eq("id", ch.id)
    .eq("attempts", ch.attempts)
    .select("id");
  if (!bumped?.length) return invalid;

  if (!ch.customer_id || !ch.code_hash || !otpMatches(ch.id, code, ch.code_hash)) {
    const left = OTP_MAX_ATTEMPTS - ch.attempts - 1;
    if (ch.customer_id) await writeCustomerAudit(ch.customer_id, "portal.login_failed", { reason: "wrong_code" });
    return { error: left > 0 ? `The code is incorrect. ${left} attempt${left === 1 ? "" : "s"} left.` : "Too many attempts. Please start again." };
  }

  const { data: consumed } = await svc
    .from("customer_otp_challenges")
    .update({ consumed_at: new Date().toISOString() })
    .eq("id", ch.id)
    .is("consumed_at", null)
    .select("id");
  if (!consumed?.length) return invalid;

  const { data: customer } = await svc.from("customers").select("portal_enabled, is_active").eq("id", ch.customer_id).maybeSingle();
  if (!customer?.portal_enabled || !customer.is_active) return { error: "Portal access is not enabled. Please contact your agent." };

  await createCustomerSession(ch.customer_id);
  await clearChallengeCookie();
  await writeCustomerAudit(ch.customer_id, "portal.login", {});
  redirect("/portal/policies");
}

export async function portalLogoutAction() {
  const session = await getCustomerSession();
  await destroyCustomerSession();
  if (session) await writeCustomerAudit(session.customerId, "portal.logout", {});
  redirect("/portal");
}
