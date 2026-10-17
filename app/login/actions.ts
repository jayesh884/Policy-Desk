"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { clientIpHash, rateLimit } from "@/lib/services/rate-limit";
import { createServiceClient } from "@/lib/supabase/service";

const schema = z.object({
  // Email address or username.
  login: z.string().trim().toLowerCase().min(3, "Enter your email or username").max(200),
  password: z.string().min(8, "Password must be at least 8 characters").max(200),
  next: z.string().optional(),
});

export type LoginState = { error?: string };

/** Sign-in events without an admin session (failed / blocked attempts). Never stores the password. */
async function auditLogin(action: string, login: string, reason: string) {
  const { error } = await createServiceClient().from("audit_logs").insert({
    actor_type: "SYSTEM",
    actor_id: null,
    action,
    entity_type: null,
    entity_id: null,
    details: { login, reason },
  });
  if (error) console.error("audit log failed", action, error.message);
}

export async function signInAction(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return { error: "Server setup incomplete: add SUPABASE_SERVICE_ROLE_KEY (Supabase secret key) to .env.local and restart." };
  }

  const ip = await clientIpHash();
  const allowed =
    (await rateLimit(`admin-login:ip:${ip}`, 10, 900)) &&
    (await rateLimit(`admin-login:user:${parsed.data.login}`, 5, 900));
  if (!allowed) {
    await auditLogin("admin.sign_in_blocked", parsed.data.login, "rate_limited");
    return { error: "Too many sign-in attempts. Please wait 15 minutes and try again." };
  }

  let email = parsed.data.login;
  if (!email.includes("@")) {
    const { data: resolved } = await createServiceClient().rpc("admin_email_for_username", { p_username: email });
    if (!resolved) {
      await auditLogin("admin.sign_in_failed", parsed.data.login, "unknown_username");
      return { error: "Incorrect username or password." };
    }
    email = resolved as string;
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password: parsed.data.password,
  });
  if (error || !data.user) {
    await auditLogin("admin.sign_in_failed", parsed.data.login, "wrong_password");
    return { error: "Incorrect email/username or password." };
  }

  const { data: admin } = await supabase.from("admin_users").select("user_id").eq("user_id", data.user.id).maybeSingle();
  if (!admin) {
    await supabase.auth.signOut();
    await auditLogin("admin.sign_in_failed", parsed.data.login, "not_an_agent");
    return { error: "This account does not have agent access." };
  }

  await supabase.from("audit_logs").insert({
    actor_type: "ADMIN",
    actor_id: data.user.id,
    action: "admin.sign_in",
    entity_type: null,
    entity_id: null,
    details: {},
  });

  const next = parsed.data.next;
  redirect(next && /^\/[a-z]/.test(next) && !next.startsWith("//") ? next : "/dashboard");
}

export async function signOutAction() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (data?.claims?.sub) {
    await supabase.from("audit_logs").insert({ actor_type: "ADMIN", actor_id: data.claims.sub, action: "admin.sign_out", entity_type: null, entity_id: null, details: {} });
  }
  await supabase.auth.signOut();
  redirect("/login");
}
