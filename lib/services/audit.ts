import "server-only";
import type { AdminContext } from "@/lib/auth/admin";
import { createServiceClient } from "@/lib/supabase/service";

/** Records an administrative action. Failures are logged, never thrown, so audits can't block work. */
export async function writeAudit(
  ctx: AdminContext,
  action: string,
  entityType: string | null,
  entityId: string | null,
  details: Record<string, unknown> = {},
) {
  const { error } = await ctx.supabase.from("audit_logs").insert({
    actor_type: "ADMIN",
    actor_id: ctx.userId,
    action,
    entity_type: entityType,
    entity_id: entityId,
    details,
  });
  if (error) console.error("audit log failed", action, error.message);
}

/** Customer-portal events (no admin session available). */
export async function writeCustomerAudit(customerId: string | null, action: string, details: Record<string, unknown> = {}) {
  const { error } = await createServiceClient().from("audit_logs").insert({
    actor_type: "CUSTOMER",
    actor_id: customerId,
    action,
    entity_type: customerId ? "customer" : null,
    entity_id: customerId,
    details,
  });
  if (error) console.error("audit log failed", action, error.message);
}
