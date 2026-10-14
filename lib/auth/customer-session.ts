import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { cache } from "react";
import { env } from "@/lib/env";
import { createServiceClient } from "@/lib/supabase/service";

export const SESSION_COOKIE = "lic_portal_session";
const SESSION_HOURS = 2;

const cookieBase = {
  httpOnly: true,
  secure: env.isProduction,
  sameSite: "strict" as const,
  path: "/portal",
};

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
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
