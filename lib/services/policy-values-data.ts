import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { VALUE_ENTRY_COLS, type ValueEntry } from "@/lib/policy-values";

/** Value entries (maturity / bonus / surrender / loan) for these policies, read in small batches. */
export async function loadValueEntries(supabase: SupabaseClient, policyIds: string[]): Promise<ValueEntry[]> {
  const out: ValueEntry[] = [];
  for (let i = 0; i < policyIds.length; i += 200) {
    const { data, error } = await supabase.from("policy_value_entries").select(VALUE_ENTRY_COLS).in("policy_id", policyIds.slice(i, i + 200));
    if (error) throw new Error(error.message);
    out.push(...((data ?? []) as ValueEntry[]));
  }
  return out;
}
