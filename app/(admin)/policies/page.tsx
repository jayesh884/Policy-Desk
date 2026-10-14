import Link from "next/link";
import { Plus, ScrollText } from "lucide-react";
import { requireAdmin } from "@/lib/auth/admin";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/primitives";
import { EmptyState, PageHeader, Pagination } from "@/components/ui/misc";
import { FilterBar } from "@/components/filter-bar";
import { PoliciesTable, type PolicyRow } from "@/components/policies/policies-table";
import { buildHref, pageParam, sanitizeSearch } from "@/lib/utils/search";
import { addMonths, currentMonthIso } from "@/lib/utils/format";
import { PAYMENT_MODES } from "@/lib/utils/normalize";

export const metadata = { title: "Policy Master" };
const PAGE_SIZE = 25;

const SORTS: Record<string, { column: string; ascending: boolean }> = {
  fup: { column: "first_unpaid_premium", ascending: true },
  number: { column: "policy_number", ascending: true },
  name: { column: "policyholder_name", ascending: true },
  doc: { column: "date_of_commencement", ascending: false },
  premium: { column: "premium_amount", ascending: false },
};

export default async function PoliciesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string; mode?: string; fup?: string; agency?: string; linked?: string; sort?: string }>;
}) {
  const sp = await searchParams;
  const { supabase } = await requireAdmin();
  const q = sanitizeSearch(sp.q);
  const page = pageParam(sp.page);
  const month = currentMonthIso();
  const sort = SORTS[sp.sort ?? "name"] ?? SORTS.name;

  let query = supabase
    .from("policies")
    .select(
      "id, policy_number, agency_code, policyholder_name, customer_id, plan_term_premium_term, sum_assured, payment_mode, premium_amount, first_unpaid_premium, date_of_commencement",
      { count: "exact" },
    )
    .order(sort.column, { ascending: sort.ascending, nullsFirst: false })
    .order("policy_number")
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);

  if (q) query = /^\d+$/.test(q) ? query.ilike("policy_number", `%${q}%`) : query.ilike("policyholder_name", `%${q}%`);
  if (sp.mode && (PAYMENT_MODES as string[]).includes(sp.mode)) query = query.eq("payment_mode", sp.mode);
  if (sp.agency && /^[0-9A-Z]{4,12}$/.test(sp.agency)) query = query.eq("agency_code", sp.agency);
  if (sp.linked === "no") query = query.is("customer_id", null);
  if (sp.fup === "overdue") query = query.lt("first_unpaid_premium", month);
  if (sp.fup === "this") query = query.eq("first_unpaid_premium", month);
  if (sp.fup === "next") query = query.eq("first_unpaid_premium", addMonths(month, 1));
  if (sp.fup === "later") query = query.gt("first_unpaid_premium", addMonths(month, 1));
  if (sp.fup === "none") query = query.is("first_unpaid_premium", null);

  const [{ data, count, error }, { data: codes }] = await Promise.all([
    query,
    supabase.from("agency_codes").select("code").order("code"),
  ]);

  return (
    <>
      <PageHeader
        title="Policy Master"
        description="All policies across your agency codes"
        actions={
          <Button asChild>
            <Link href="/policies/new">
              <Plus /> Add policy
            </Link>
          </Button>
        }
      />
      <Card className="overflow-hidden">
        <FilterBar
          placeholder="Search policy number or policyholder name"
          filters={[
            { name: "mode", label: "All modes", options: PAYMENT_MODES.map((m) => ({ value: m, label: m })) },
            {
              name: "fup",
              label: "Any F.U.P.",
              options: [
                { value: "overdue", label: "Overdue" },
                { value: "this", label: "Due this month" },
                { value: "next", label: "Due next month" },
                { value: "later", label: "Later" },
                { value: "none", label: "No F.U.P." },
              ],
            },
            { name: "agency", label: "All agency codes", options: (codes ?? []).map((c) => ({ value: c.code, label: c.code })) },
            { name: "linked", label: "Linked & unlinked", options: [{ value: "no", label: "Not linked to customer" }] },
            {
              name: "sort",
              label: "Sort: name",
              options: [
                { value: "fup", label: "Sort: F.U.P." },
                { value: "number", label: "Sort: policy no." },
                { value: "doc", label: "Sort: newest D.O.C." },
                { value: "premium", label: "Sort: premium" },
              ],
            },
          ]}
        />
        {error ? (
          <p className="p-6 text-sm text-destructive">Could not load policies: {error.message}</p>
        ) : data?.length ? (
          <>
            <div className="border-t">
              <PoliciesTable rows={data as PolicyRow[]} />
            </div>
            <Pagination page={page} pageSize={PAGE_SIZE} total={count ?? 0} makeHref={(p) => buildHref("/policies", { ...sp, page: p })} />
          </>
        ) : (
          <EmptyState
            icon={ScrollText}
            title={q || sp.mode || sp.fup ? "No policies match these filters" : "No policies yet"}
            description="Import the Excel Master Report to populate the Policy Master."
            className="border-t"
          />
        )}
      </Card>
    </>
  );
}
