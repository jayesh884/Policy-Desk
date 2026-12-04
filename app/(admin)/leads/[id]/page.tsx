import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth/admin";
import { LeadWizard } from "@/components/leads/lead-wizard";
import type { LeadData, LeadKind, LeadStatus } from "@/lib/leads/schema";

export const metadata = { title: "Lead" };

export default async function LeadPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { supabase } = await requireAdmin();
  const [{ data: lead }, { data: codes }] = await Promise.all([
    supabase.from("leads").select("id, kind, status, data, updated_at, customer_id, policy_id").eq("id", id).maybeSingle(),
    supabase.from("agency_codes").select("code").eq("is_active", true).order("code"),
  ]);
  if (!lead) notFound();
  return (
    <LeadWizard
      // A fresh wizard per lead (state does not carry over between leads).
      key={lead.id}
      lead={{
        id: lead.id,
        kind: lead.kind as LeadKind,
        status: lead.status as LeadStatus,
        data: (lead.data ?? {}) as LeadData,
        updated_at: lead.updated_at,
        customer_id: lead.customer_id,
        policy_id: lead.policy_id,
      }}
      agencyCodes={(codes ?? []).map((c) => c.code as string)}
    />
  );
}
