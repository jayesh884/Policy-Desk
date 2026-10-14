import Link from "next/link";
import { History } from "lucide-react";
import { requireAdmin } from "@/lib/auth/admin";
import { Card, Table, TBody, TD, TH, THead, TR } from "@/components/ui/primitives";
import { EmptyState, PageHeader, Pagination } from "@/components/ui/misc";
import { FilterBar } from "@/components/filter-bar";
import { FIELD_LABEL } from "@/lib/constants";
import { displayFieldValue } from "@/lib/utils/display";
import { formatDateTime } from "@/lib/utils/format";
import { buildHref, pageParam, sanitizeSearch } from "@/lib/utils/search";

export const metadata = { title: "F.U.P. History" };
const PAGE_SIZE = 50;

export default async function FupHistoryPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string; field?: string }>;
}) {
  const sp = await searchParams;
  const { supabase } = await requireAdmin();
  const page = pageParam(sp.page);
  const q = sanitizeSearch(sp.q);
  const field = sp.field === "all" ? null : "policy.first_unpaid_premium";

  let policyIds: string[] | null = null;
  if (q) {
    const pq = supabase.from("policies").select("id").limit(200);
    const { data } = /^\d+$/.test(q) ? await pq.ilike("policy_number", `%${q}%`) : await pq.ilike("policyholder_name", `%${q}%`);
    policyIds = (data ?? []).map((p) => p.id);
  }

  let query = supabase
    .from("policy_update_history")
    .select("id, policy_id, field_name, previous_value, new_value, updated_at, update_reason, source_import_id, policies(policy_number, policyholder_name)", {
      count: "exact",
    })
    .order("updated_at", { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (field) query = query.eq("field_name", field);
  if (policyIds) query = policyIds.length ? query.in("policy_id", policyIds) : query.eq("policy_id", "00000000-0000-0000-0000-000000000000");
  const { data, count } = await query;

  return (
    <>
      <PageHeader
        title={field ? "F.U.P. update history" : "All policy changes"}
        description="Every change with previous value, new value, source and reason"
      />
      <Card className="overflow-hidden">
        <FilterBar
          placeholder="Search policy number or name"
          filters={[{ name: "field", label: "F.U.P. changes only", options: [{ value: "all", label: "All field changes" }] }]}
        />
        {data?.length ? (
          <>
            <div className="border-t">
              <Table>
                <THead>
                  <TR>
                    <TH>When</TH>
                    <TH>Policy</TH>
                    {!field && <TH>Field</TH>}
                    <TH>Previous</TH>
                    <TH>New</TH>
                    <TH>Source / reason</TH>
                  </TR>
                </THead>
                <TBody>
                  {data.map((h) => {
                    const pol = h.policies as unknown as { policy_number: string; policyholder_name: string } | null;
                    return (
                      <TR key={h.id}>
                        <TD className="whitespace-nowrap text-muted-foreground">{formatDateTime(h.updated_at)}</TD>
                        <TD className="min-w-[180px]">
                          <Link href={`/policies/${h.policy_id}`} className="tabular font-medium text-primary hover:underline">
                            {pol?.policy_number}
                          </Link>
                          <p className="text-xs text-muted-foreground">{pol?.policyholder_name}</p>
                        </TD>
                        {!field && <TD className="whitespace-nowrap">{FIELD_LABEL[h.field_name] ?? h.field_name}</TD>}
                        <TD className="tabular text-muted-foreground">{displayFieldValue(h.field_name, h.previous_value)}</TD>
                        <TD className="tabular font-medium">{displayFieldValue(h.field_name, h.new_value)}</TD>
                        <TD className="min-w-[220px] text-muted-foreground">
                          {h.source_import_id ? (
                            <Link href={`/imports/${h.source_import_id}`} className="hover:underline">
                              {h.update_reason}
                            </Link>
                          ) : (
                            h.update_reason
                          )}
                        </TD>
                      </TR>
                    );
                  })}
                </TBody>
              </Table>
            </div>
            <Pagination page={page} pageSize={PAGE_SIZE} total={count ?? 0} makeHref={(p) => buildHref("/fup-history", { ...sp, page: p })} />
          </>
        ) : (
          <EmptyState icon={History} title="No changes recorded" className="border-t" />
        )}
      </Card>
    </>
  );
}
