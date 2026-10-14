import "server-only";
import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { createServiceClient } from "@/lib/supabase/service";

/** Best-effort client IP (Vercel sets x-forwarded-for). Only a hash is ever stored. */
export async function clientIpHash(): Promise<string> {
  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
  return createHash("sha256").update(`ip:${ip}`).digest("hex").slice(0, 32);
}

/**
 * Fixed-window rate limit backed by Postgres so it works across serverless
 * instances. Returns true if the action is allowed.
 */
export async function rateLimit(key: string, limit: number, windowSeconds: number): Promise<boolean> {
  const supabase = createServiceClient();
  const { data, error } = await supabase.rpc("rate_limit_hit", {
    p_key: key,
    p_limit: limit,
    p_window_seconds: windowSeconds,
  });
  if (error) {
    // Fail closed: if the limiter is unavailable, deny sensitive actions.
    console.error("rate_limit_hit failed", error.message);
    return false;
  }
  return data === true;
}
