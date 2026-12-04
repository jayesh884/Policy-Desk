import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { AGENT } from "@/lib/agent-profile";
import type { AgentInfo } from "./form-pdf";

/** Agent details for lead PDFs: Settings → "Agent details", falling back to the site profile. */
export async function loadAgentInfo(supabase: SupabaseClient): Promise<AgentInfo> {
  const { data: s } = await supabase.from("agent_settings").select("*").maybeSingle();
  return {
    name: (s?.agent_name as string | null) || AGENT.name,
    code: (s?.agent_code as string | null) ?? null,
    mobile: (s?.mobile as string | null) || AGENT.phones[0],
    branch: (s?.branch as string | null) ?? null,
    licence: (s?.licence_no as string | null) ?? null,
    licenceExpiry: (s?.licence_expiry as string | null) ?? null,
  };
}
