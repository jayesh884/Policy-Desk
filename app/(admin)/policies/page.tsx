import Link from "next/link";
import { FileSpreadsheet, FileText, Plus, ScrollText } from "lucide-react";
import { requireAdmin } from "@/lib/auth/admin";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/primitives";
import { EmptyState, PageHeader, Pagination } from "@/components/ui/misc";
import { FilterBar } from "@/components/filter-bar";
import { PoliciesTable, type PolicyRow } from "@/components/policies/policies-table";
import { buildHref, pageParam, sanitizeSearch } from "@/lib/utils/search";
import { PAYMENT_MODES } from "@/lib/utils/normalize";
import { applyPolicyFilters, describePolicyFilters, pickPolicyFilters } from "@/lib/services/policy-filters";

export const metadata = { title: "Policy Master" };
const PAGE_SIZE = 25;

export default async function PoliciesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string; mode?: string; fup?: string; agency?: string; linked?: string; sort?: string }>;
}) {
  const sp = await searchParams;
  const { supabase } = await requireAdmin();
  const q = sanitizeSearch(sp.q);
  const page = pageParam(sp.page);
  const filters = pickPolicyFilters(sp);
  const exportQuery = buildHref("", { ...filters }).replace(/^\?/, "");

  const query = applyPolicyFilters(
    supabase
      .from("policies")
      .select(
        "id, policy_number, agency_code, policyholder_name, customer_id, plan_term_premium_term, plan_number, premium_paying_term, maturity_date, policy_status, sum_assured, payment_mode, premium_amount, first_unpaid_premium, date_of_commencement",
        { count: "exact" },
      ),
    filters,
  ).range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);

  const [{ data, count, error }, { data: codes }] = await Promise.all([
    query,
    supabase.from("agency_codes").select("code").order("code"),
  ]);

  return (
    <>
      <PageHeader
        title="Policy Master"
        description={describePolicyFilters(filters) === "All policies" ? "All policies across your agency codes" : `Filtered: ${describePolicyFilters(filters)}`}
        actions={
          <>
            <Button variant="outline" asChild>
              <a href={`/policies/export?format=xlsx${exportQuery ? `&${exportQuery}` : ""}`} download>
                <FileSpreadsheet /> Export Excel
              </a>
            </Button>
            <Button variant="outline" asChild>
              <a href={`/policies/export?format=pdf${exportQuery ? `&${exportQuery}` : ""}`} download>
                <FileText /> Export PDF
              </a>
            </Button>
            <Button asChild>
              <Link href="/policies/new">
                <Plus /> Add policy
              </Link>
            </Button>
          </>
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
