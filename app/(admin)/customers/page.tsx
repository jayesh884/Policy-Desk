import Link from "next/link";
import { UserPlus, Users } from "lucide-react";
import { requireAdmin } from "@/lib/auth/admin";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/primitives";
import { EmptyState, PageHeader, Pagination } from "@/components/ui/misc";
import { FilterBar } from "@/components/filter-bar";
import { CustomersTable, type CustomerRow } from "@/components/customers/customers-table";
import { buildHref, pageParam, sanitizeSearch } from "@/lib/utils/search";

export const metadata = { title: "Customers" };
const PAGE_SIZE = 25;

export default async function CustomersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string; status?: string; portal?: string; family?: string }>;
}) {
  const sp = await searchParams;
  const { supabase } = await requireAdmin();
  const q = sanitizeSearch(sp.q);
  const page = pageParam(sp.page);

  let query = supabase
    .from("customers")
    .select("id, full_name, mobile_number, date_of_birth, email, is_active, portal_enabled, family_head_id, policies(count)", { count: "exact" })
    .order("full_name", { ascending: true })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);

  if (sp.status === "inactive") query = query.eq("is_active", false);
  else if (sp.status !== "all") query = query.eq("is_active", true);
  if (sp.portal === "enabled") query = query.eq("portal_enabled", true);
  if (sp.family === "heads" || sp.family === "any") {
    const { data: links } = await supabase.from("customers").select("id, family_head_id").not("family_head_id", "is", null).eq("is_active", true);
    const heads = [...new Set((links ?? []).map((l) => l.family_head_id as string))];
    const ids = sp.family === "heads" ? heads : [...heads, ...(links ?? []).map((l) => l.id as string)];
    query = ids.length ? query.in("id", ids) : query.in("id", ["00000000-0000-0000-0000-000000000000"]);
  }

  if (q) {
    if (/^\d{5,}$/.test(q)) {
      // Digits: mobile number or policy number.
      const { data: pols } = await supabase.from("policies").select("customer_id").ilike("policy_number", `%${q}%`).limit(200);
      const ids = [...new Set((pols ?? []).map((p) => p.customer_id).filter(Boolean))];
      query = ids.length
        ? query.or(`mobile_number.ilike.%${q}%,id.in.(${ids.join(",")})`)
        : query.ilike("mobile_number", `%${q}%`);
    } else {
      query = query.ilike("full_name", `%${q}%`);
    }
  }

  const { data, count, error } = await query;
  // Family info for this page: head names and member counts.
  const pageIds = (data ?? []).map((c) => c.id as string);
  const headIds = [...new Set((data ?? []).map((c) => c.family_head_id as string | null).filter((v): v is string => !!v))];
  const [{ data: heads }, { data: memberLinks }] = await Promise.all([
    headIds.length ? supabase.from("customers").select("id, full_name").in("id", headIds) : Promise.resolve({ data: [] as { id: string; full_name: string }[] }),
    pageIds.length
      ? supabase.from("customers").select("family_head_id").in("family_head_id", pageIds).eq("is_active", true)
      : Promise.resolve({ data: [] as { family_head_id: string }[] }),
  ]);
  const headName = new Map((heads ?? []).map((h) => [h.id as string, h.full_name as string]));
  const rows: CustomerRow[] = (data ?? []).map((c) => ({
    ...c,
    policy_count: (c.policies as unknown as { count: number }[])?.[0]?.count ?? 0,
    family_head_name: c.family_head_id ? headName.get(c.family_head_id as string) ?? null : null,
    family_member_count: (memberLinks ?? []).filter((m) => m.family_head_id === c.id).length,
  }));

  return (
    <>
      <PageHeader
        title="Customers"
        description="Policyholders and their contact details"
        actions={
          <Button asChild>
            <Link href="/customers/new">
              <UserPlus /> Add customer
            </Link>
          </Button>
        }
      />
      <Card className="overflow-hidden">
        <FilterBar
          placeholder="Search name, mobile or policy number"
          filters={[
            { name: "status", label: "Active", options: [{ value: "inactive", label: "Inactive" }, { value: "all", label: "All" }] },
            { name: "portal", label: "Portal: any", options: [{ value: "enabled", label: "Portal enabled" }] },
            {
              name: "family",
              label: "Family: any",
              options: [
                { value: "heads", label: "Family heads" },
                { value: "any", label: "In a family" },
              ],
            },
          ]}
        />
        {error ? (
          <p className="p-6 text-sm text-destructive">Could not load customers: {error.message}</p>
        ) : rows.length ? (
          <>
            <div className="border-t">
              <CustomersTable rows={rows} />
            </div>
            <Pagination
              page={page}
              pageSize={PAGE_SIZE}
              total={count ?? 0}
              makeHref={(p) => buildHref("/customers", { ...sp, page: p })}
            />
          </>
        ) : (
          <EmptyState
            icon={Users}
            title={q ? "No customers match your search" : "No customers yet"}
            description={q ? "Try a different name, mobile or policy number." : "Import your Excel Master Report or add a customer manually."}
            className="border-t"
          />
        )}
      </Card>
    </>
  );
}
