import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export interface AdminContext {
  supabase: Awaited<ReturnType<typeof createClient>>;
  userId: string;
  email: string;
  fullName: string;
}

type Claims = {
  sub: string;
  email?: string;
  app_metadata?: { portal_role?: string; full_name?: string };
  user_metadata?: { full_name?: string };
};

/**
 * Verifies the session JWT locally (ES256 signing keys, cached JWKS) — no network
 * round-trip per request. The admin flag lives in app_metadata.portal_role, which
 * users cannot modify; RLS still checks admin_users on every database query.
 */
async function resolveAdmin(): Promise<{ ctx: AdminContext | null; reason?: "signed_out" | "not_admin" }> {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  const claims = data?.claims as Claims | undefined;
  if (error || !claims?.sub) return { ctx: null, reason: "signed_out" };

  if (claims.app_metadata?.portal_role !== "admin") {
    // Fallback for tokens issued before the claim existed: check the table once.
    const { data: admin } = await supabase.from("admin_users").select("full_name").eq("user_id", claims.sub).maybeSingle();
    if (!admin) return { ctx: null, reason: "not_admin" };
    return {
      ctx: { supabase, userId: claims.sub, email: claims.email ?? "", fullName: admin.full_name || claims.email || "Admin" },
    };
  }

  return {
    ctx: {
      supabase,
      userId: claims.sub,
      email: claims.email ?? "",
      fullName: claims.app_metadata.full_name || claims.user_metadata?.full_name || claims.email || "Admin",
    },
  };
}

/** For pages and layouts. Cached per request so layout and page share one check. */
export const requireAdmin = cache(async (): Promise<AdminContext> => {
  const { ctx, reason } = await resolveAdmin();
  if (!ctx) redirect(reason === "not_admin" ? "/login?error=not_admin" : "/login");
  return ctx;
});

/** For Server Actions and route handlers: throws instead of redirecting. */
export async function requireAdminAction(): Promise<AdminContext> {
  const { ctx, reason } = await resolveAdmin();
  if (!ctx) {
    throw new Error(reason === "not_admin" ? "You are not authorized to perform this action." : "Your session has expired. Please sign in again.");
  }
  return ctx;
}
