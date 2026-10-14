import "server-only";
import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { cache } from "react";
import { env } from "@/lib/env";
import { createServiceClient } from "@/lib/supabase/service";

export const SESSION_COOKIE = "lic_portal_session";
export const CHALLENGE_COOKIE = "lic_portal_challenge";
export const OTP_MINUTES = 10;
export const OTP_MAX_ATTEMPTS = 5;
const SESSION_HOURS = 2;

const cookieBase = {
  httpOnly: true,
  secure: env.isProduction,
  sameSite: "strict" as const,
  path: "/portal",
};

export function generateOtp(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

/** OTPs are stored as HMACs keyed with a server secret, never in plain text. */
export function hashOtp(challengeId: string, code: string): string {
  return createHmac("sha256", env.otpSecret).update(`${challengeId}:${code}`).digest("hex");
}

export function otpMatches(challengeId: string, code: string, storedHash: string): boolean {
  const a = Buffer.from(hashOtp(challengeId, code), "hex");
  const b = Buffer.from(storedHash, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export async function setChallengeCookie(challengeId: string) {
  (await cookies()).set(CHALLENGE_COOKIE, challengeId, { ...cookieBase, maxAge: OTP_MINUTES * 60 });
}

export async function readChallengeCookie(): Promise<string | null> {
  const v = (await cookies()).get(CHALLENGE_COOKIE)?.value ?? null;
  return v && /^[0-9a-f-]{36}$/.test(v) ? v : null;
}

export async function clearChallengeCookie() {
  (await cookies()).delete({ name: CHALLENGE_COOKIE, path: "/portal" });
}

/** Creates a server-side session row and sets an opaque, HttpOnly cookie. */
export async function createCustomerSession(customerId: string) {
  const token = randomBytes(32).toString("base64url");
  const expires = new Date(Date.now() + SESSION_HOURS * 3600_000);
  const supabase = createServiceClient();
  const { error } = await supabase.from("customer_sessions").insert({
    customer_id: customerId,
    token_hash: hashToken(token),
    expires_at: expires.toISOString(),
  });
  if (error) throw new Error("Could not start a session. Please try again.");
  (await cookies()).set(SESSION_COOKIE, token, { ...cookieBase, expires });
}

/** Returns the verified customer id for this request, or null. */
export const getCustomerSession = cache(async (): Promise<{ customerId: string; sessionId: string } | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token || token.length < 40) return null;
  const supabase = createServiceClient();
  const { data } = await supabase
    .from("customer_sessions")
    .select("id, customer_id, expires_at, revoked_at")
    .eq("token_hash", hashToken(token))
    .maybeSingle();
  if (!data || data.revoked_at || new Date(data.expires_at) <= new Date()) return null;

  // Portal access can be revoked by the agent at any time.
  const { data: customer } = await supabase
    .from("customers")
    .select("portal_enabled, is_active")
    .eq("id", data.customer_id)
    .maybeSingle();
  if (!customer?.portal_enabled || !customer.is_active) return null;

  return { customerId: data.customer_id as string, sessionId: data.id as string };
});

export async function destroyCustomerSession() {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) {
    await createServiceClient()
      .from("customer_sessions")
      .update({ revoked_at: new Date().toISOString() })
      .eq("token_hash", hashToken(token));
  }
  store.delete({ name: SESSION_COOKIE, path: "/portal" });
}
