import { ShieldCheck } from "lucide-react";
import { requireAdmin } from "@/lib/auth/admin";
import { Card, CardContent } from "@/components/ui/primitives";
import { EmptyState, PageHeader, Pagination } from "@/components/ui/misc";
import { FilterBar } from "@/components/filter-bar";
import { PortalAccessRow, type PortalRow } from "@/components/customers/portal-access-row";
import { buildHref, pageParam, sanitizeSearch } from "@/lib/utils/search";

export const metadata = { title: "Portal Access" };
const PAGE_SIZE = 30;

export default async function PortalAccessPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string; state?: string }>;
}) {
  const sp = await searchParams;
  const { supabase } = await requireAdmin();
  const page = pageParam(sp.page);
  const q = sanitizeSearch(sp.q);

  let query = supabase
    .from("customers")
    .select("id, full_name, date_of_birth, email, portal_enabled, policies(count)", { count: "exact" })
    .eq("is_active", true)
    .order("portal_enabled", { ascending: false })
    .order("full_name")
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (q) query = query.ilike("full_name", `%${q}%`);
  if (sp.state === "enabled") query = query.eq("portal_enabled", true);
  if (sp.state === "off") query = query.eq("portal_enabled", false);
  const { data, count } = await query;

  const ids = (data ?? []).map((c) => c.id);
  const { data: logins } = ids.length
    ? await supabase
        .from("audit_logs")
        .select("entity_id, created_at")
        .eq("action", "portal.login")
        .in("entity_id", ids)
        .order("created_at", { ascending: false })
        .limit(500)
    : { data: [] as { entity_id: string; created_at: string }[] };
  const lastLogin = new Map<string, string>();
  for (const l of logins ?? []) if (!lastLogin.has(l.entity_id)) lastLogin.set(l.entity_id, l.created_at);

  const rows: PortalRow[] = (data ?? []).map((c) => ({
    id: c.id,
    full_name: c.full_name,
    date_of_birth: c.date_of_birth,
    email: c.email,
    portal_enabled: c.portal_enabled,
    policy_count: (c.policies as unknown as { count: number }[])?.[0]?.count ?? 0,
    last_login: lastLogin.get(c.id) ?? null,
  }));

  return (
    <>
      <PageHeader
        title="Customer portal access"
        description="Customers sign in with policy number + date of birth, then a one-time code sent to the email you confirm here."
      />
      <Card className="mb-4">
        <CardContent className="pt-4 text-sm text-muted-foreground md:pt-5">
          Only enable access after confirming the email address with the customer. Changing a customer&apos;s email on their profile
          turns access off until you re-enable it. Turning access off signs the customer out immediately.
        </CardContent>
      </Card>
      <Card className="overflow-hidden">
        <FilterBar
          placeholder="Search customer name"
          filters={[
            {
              name: "state",
              label: "All customers",
              options: [
                { value: "enabled", label: "Portal enabled" },
                { value: "off", label: "Portal off" },
              ],
            },
          ]}
        />
        {rows.length ? (
          <>
            <ul className="divide-y border-t">
              {rows.map((c) => (
                <PortalAccessRow key={c.id} c={c} />
              ))}
            </ul>
            <Pagination page={page} pageSize={PAGE_SIZE} total={count ?? 0} makeHref={(p) => buildHref("/portal-access", { ...sp, page: p })} />
          </>
        ) : (
          <EmptyState icon={ShieldCheck} title="No customers found" className="border-t" />
        )}
      </Card>
    </>
  );
}
