import { ListChecks } from "lucide-react";
import { requireAdmin } from "@/lib/auth/admin";
import { Badge, Card, Table, TBody, TD, TH, THead, TR } from "@/components/ui/primitives";
import { EmptyState, PageHeader, Pagination } from "@/components/ui/misc";
import { FilterBar } from "@/components/filter-bar";
import { formatDateTime } from "@/lib/utils/format";
import { buildHref, pageParam, sanitizeSearch } from "@/lib/utils/search";
import { createServiceClient } from "@/lib/supabase/service";

export const metadata = { title: "Audit Logs" };
const PAGE_SIZE = 50;

const ACTIONS = [
  "admin.sign_in",
  "admin.sign_in_failed",
  "admin.sign_in_blocked",
  "admin.sign_out",
  "admin.profile_updated",
  "admin.password_changed",
  "backup.downloaded",
  "reminder.whatsapp_sent",
  "policy.fup_moved_back",
  "portal.fup_marked_paid",
  "portal.contact_updated",
  "portal.login_blocked",
  "import.decision",
  "import.file_downloaded",
  "import.report_downloaded",
  "customer.created",
  "customer.updated",
  "customer.merged",
  "policy.created",
  "policy.updated",
  "policy.customer_linked",
  "policy.premium_marked_paid",
  "fup_request.approved",
  "fup_request.rejected",
  "portal.fup_reported",
  "import.staged",
  "import.bulk_decision",
  "import.applied",
  "import.discarded",
  "portal.enabled",
  "portal.disabled",
  "customer.exported",
  "policies.exported",
  "portal.bulk_enabled",
  "portal.login",
  "portal.login_failed",
  "portal.logout",
  "portal.statement_downloaded",
  "settings.agency_code",
];

function summarize(details: Record<string, unknown>): string {
  return Object.entries(details)
    .filter(([, v]) => v !== null && v !== undefined && typeof v !== "object")
    .map(([k, v]) => `${k.replace(/_/g, " ")}: ${v}`)
    .join(" · ");
}

export default async function AuditLogsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string; action?: string; actor?: string }>;
}) {
  const sp = await searchParams;
  const { supabase } = await requireAdmin();
  // Keep 15 days of logs (a daily database job does the same).
  await createServiceClient().rpc("purge_old_audit_logs");
  const page = pageParam(sp.page);
  const q = sanitizeSearch(sp.q);

  let query = supabase
    .from("audit_logs")
    .select("id, actor_type, actor_id, action, entity_type, entity_id, details, created_at", { count: "exact" })
    .order("created_at", { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (sp.action && ACTIONS.includes(sp.action)) query = query.eq("action", sp.action);
  if (sp.actor && ["ADMIN", "CUSTOMER", "SYSTEM"].includes(sp.actor)) query = query.eq("actor_type", sp.actor);
  if (q) query = query.ilike("action", `%${q}%`);
  const { data, count } = await query;

  return (
    <>
      <PageHeader
        title="Audit logs"
        description="Every agent, customer and system action. Entries are kept for 15 days, then removed automatically."
      />
      <Card className="overflow-hidden">
        <FilterBar
          placeholder="Search action"
          filters={[
            { name: "action", label: "All actions", options: ACTIONS.map((a) => ({ value: a, label: a })) },
            {
              name: "actor",
              label: "All actors",
              options: [
                { value: "ADMIN", label: "Agent" },
                { value: "CUSTOMER", label: "Customer" },
                { value: "SYSTEM", label: "System (failed sign-ins)" },
              ],
            },
          ]}
        />
        {data?.length ? (
          <>
            <div className="border-t">
              <Table>
                <THead>
                  <TR>
                    <TH>When</TH>
                    <TH>Actor</TH>
                    <TH>Action</TH>
                    <TH>Details</TH>
                  </TR>
                </THead>
                <TBody>
                  {data.map((l) => (
                    <TR key={l.id}>
                      <TD className="whitespace-nowrap text-muted-foreground">{formatDateTime(l.created_at)}</TD>
                      <TD>
                        <Badge variant={l.actor_type === "ADMIN" ? "default" : l.actor_type === "CUSTOMER" ? "info" : "neutral"}>
                          {l.actor_type === "ADMIN" ? "Agent" : l.actor_type.toLowerCase()}
                        </Badge>
                      </TD>
                      <TD className="whitespace-nowrap font-mono text-xs">{l.action}</TD>
                      <TD className="min-w-[260px] text-xs text-muted-foreground">{summarize(l.details as Record<string, unknown>)}</TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            </div>
            <Pagination page={page} pageSize={PAGE_SIZE} total={count ?? 0} makeHref={(p) => buildHref("/audit-logs", { ...sp, page: p })} />
          </>
        ) : (
          <EmptyState icon={ListChecks} title="No audit entries" className="border-t" />
        )}
      </Card>
    </>
  );
}
