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
  if (!allowed) return { error: "Too many sign-in attempts. Please wait 15 minutes and try again." };

  let email = parsed.data.login;
  if (!email.includes("@")) {
    const { data: resolved } = await createServiceClient().rpc("admin_email_for_username", { p_username: email });
    if (!resolved) return { error: "Incorrect username or password." };
    email = resolved as string;
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password: parsed.data.password,
  });
  if (error || !data.user) return { error: "Incorrect email/username or password." };

  const { data: admin } = await supabase.from("admin_users").select("user_id").eq("user_id", data.user.id).maybeSingle();
  if (!admin) {
    await supabase.auth.signOut();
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
  await supabase.auth.signOut();
  redirect("/login");
}
