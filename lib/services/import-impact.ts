/** What applying a staged import will do, computed from the current decisions. */
export interface ImportImpact {
  newPolicies: number;
  fupUpdates: number;
  otherUpdates: number;
  commissionRows: number;
  unchanged: number;
  skipped: number;
  pending: number;
}

export interface ImpactRow {
  decision: string;
  action: string;
  proposed_changes: Record<string, unknown> | null;
  create_policy?: boolean | null;
}

export function computeImpact(rows: ImpactRow[]): ImportImpact {
  const i: ImportImpact = { newPolicies: 0, fupUpdates: 0, otherUpdates: 0, commissionRows: 0, unchanged: 0, skipped: 0, pending: 0 };
  for (const r of rows) {
    if (r.decision === "PENDING") {
      i.pending++;
      continue;
    }
    if (r.decision === "REJECTED") {
      i.skipped++;
      continue;
    }
    if (r.action === "CREATE") i.newPolicies++;
    else if (r.action === "RECORD") {
      i.commissionRows++;
      if (r.create_policy) i.newPolicies++;
      if (Object.keys(r.proposed_changes ?? {}).includes("policy.first_unpaid_premium")) i.fupUpdates++;
    } else if (r.action === "UPDATE") {
      const keys = Object.keys(r.proposed_changes ?? {});
      if (keys.includes("policy.first_unpaid_premium")) i.fupUpdates++;
      // Refreshing the latest due-list info alone is not a change to the policy data.
      else if (keys.some((k) => !k.startsWith("policy.due_list_") && k !== "policy.first_unpaid_premium_source")) i.otherUpdates++;
      else i.unchanged++;
    } else i.unchanged++;
  }
  return i;
}
