import Link from "next/link";
import { cn } from "@/lib/utils/cn";
import { notFound } from "next/navigation";
import { Pencil, ScrollText, ShieldCheck, ShieldOff } from "lucide-react";
import { requireAdmin } from "@/lib/auth/admin";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardContent, CardHeader, CardTitle } from "@/components/ui/primitives";
import { EmptyState, Field, PageHeader } from "@/components/ui/misc";
import { FupBadge } from "@/components/policies/fup-badge";
import { MergeCustomerDialog } from "@/components/customers/merge-dialog";
import { FamilyCard, type FamilyMember, type FamilyPolicy } from "@/components/customers/family-card";
import { formatDate, formatINR } from "@/lib/utils/format";
import { ShareActions } from "@/components/share-actions";
import { CopyButton } from "@/components/copy-button";
import { PolicyStatusBadge } from "@/components/policies/policy-status-badge";
import { planName } from "@/lib/lic-plans";
import { customerShareText, whatsappLink, type SharePolicy } from "@/lib/services/share-text";

export const metadata = { title: "Customer" };

export default async function CustomerDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { supabase } = await requireAdmin();

  const [{ data: c }, { data: policies }] = await Promise.all([
    supabase.from("customers").select("*").eq("id", id).maybeSingle(),
    supabase
      .from("policies")
      .select(
        "id, policy_number, agency_code, policyholder_name, plan_term_premium_term, plan_number, premium_paying_term, sum_assured, payment_mode, premium_amount, first_unpaid_premium, date_of_commencement, maturity_date, policy_status, manual_status",
      )
      .eq("customer_id", id)
      .order("date_of_commencement", { ascending: true }),
  ]);
  if (!c) notFound();

  // Family: the head and everyone pointing at it.
  const rootId = (c.family_head_id as string | null) ?? c.id;
  const { data: fam } = await supabase
    .from("customers")
    .select("id, full_name, date_of_birth, mobile_number, family_head_id")
    .or(`id.eq.${rootId},family_head_id.eq.${rootId}`)
    .eq("is_active", true)
    .order("full_name");
  const famIds = (fam ?? []).map((m) => m.id as string);
  const { data: famPolicies } = famIds.length > 1
    ? await supabase
        .from("policies")
        .select("id, policy_number, policyholder_name, customer_id, premium_amount, sum_assured, first_unpaid_premium, payment_mode, date_of_commencement, premium_paying_term, maturity_date, policy_status, manual_status, plan_number, plan_term_premium_term")
        .in("customer_id", famIds)
        .order("policyholder_name")
    : { data: [] };
  const familyMembers: FamilyMember[] = (fam ?? [])
    .map((m) => ({
      id: m.id as string,
      full_name: m.full_name as string,
      date_of_birth: m.date_of_birth as string | null,
      mobile_number: m.mobile_number as string | null,
      is_head: m.id === rootId,
      policy_count: (famPolicies ?? []).filter((p) => p.customer_id === m.id).length,
    }))
    .sort((a, b) => Number(b.is_head) - Number(a.is_head));

  const totalSA = (policies ?? []).reduce((a, p) => a + Number(p.sum_assured ?? 0), 0);
  const shareText = customerShareText(c, (policies ?? []) as SharePolicy[]);

  return (
    <>
      <PageHeader
        title={c.full_name}
        back={{ href: "/customers", label: "Customers" }}
        description={
          <span className="flex flex-wrap items-center gap-2">
            {c.is_active ? <Badge variant="success">Active</Badge> : <Badge variant="neutral">Inactive</Badge>}
            {c.portal_enabled ? (
              <Badge variant="info">
                <ShieldCheck className="h-3 w-3" /> Portal enabled
              </Badge>
            ) : (
              <Badge variant="neutral">
                <ShieldOff className="h-3 w-3" /> Portal off
              </Badge>
            )}
          </span>
        }
        actions={
          <>
            <ShareActions text={shareText} whatsappHref={whatsappLink(shareText, c.mobile_number)} pdfHref={`/customers/${c.id}/export`} />
            <MergeCustomerDialog sourceId={c.id} sourceName={c.full_name} sourceDob={c.date_of_birth} />
            <Button asChild>
              <Link href={`/customers/${c.id}/edit`}>
                <Pencil /> Edit
              </Link>
            </Button>
          </>
        }
      />

      <div className="grid gap-4 xl:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Contact details</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid gap-4">
              <Field label="Date of birth">{formatDate(c.date_of_birth)}</Field>
              <Field label="Mobile">{c.mobile_number ?? "—"}</Field>
              <Field label="Email">{c.email ?? "—"}</Field>
              <Field label="Address">{c.address ?? "—"}</Field>
            </dl>
            <Button variant="outline" size="sm" className="mt-5 w-full" asChild>
              <Link href={`/portal-access?q=${encodeURIComponent(c.full_name)}`}>Manage portal access</Link>
            </Button>
          </CardContent>
        </Card>

        <Card className="xl:col-span-2">
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>Policies ({policies?.length ?? 0})</CardTitle>
              {totalSA > 0 && <p className="mt-1 text-sm text-muted-foreground">Total sum assured {formatINR(totalSA, true)}</p>}
            </div>
            <Button variant="outline" size="sm" asChild>
              <Link href={`/policies/new?customer=${c.id}`}>Add policy</Link>
            </Button>
          </CardHeader>
          <CardContent className="px-0 md:px-0">
            {policies?.length ? (
              <ul className="divide-y border-t">
                {policies.map((p) => (
                  <li key={p.id}>
                    <Link
                      href={`/policies/${p.id}`}
                      className={cn(
                        "flex items-center gap-3 px-4 py-3 hover:bg-muted/50 md:px-5",
                        p.manual_status && "bg-red-50/80 shadow-[inset_3px_0_0_rgb(239_68_68)] hover:bg-red-50",
                      )}
                    >
                      <div className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-md", p.manual_status ? "bg-red-100 text-red-600" : "bg-accent text-primary")}>
                        <ScrollText className="h-[18px] w-[18px]" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="flex items-center gap-0.5">
                          <span className="tabular font-medium">{p.policy_number}</span>
                          <CopyButton value={p.policy_number} label="Copy policy number" className="h-6 w-6" />
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
                          Plan {p.plan_term_premium_term ?? "—"}
                          {planName(p) ? ` (${planName(p)})` : ""} · SA {formatINR(p.sum_assured, true)} · {p.payment_mode ?? "—"}{" "}
                          {formatINR(p.premium_amount)} · Agency {p.agency_code}
                        </p>
                      </div>
                      <span className="flex shrink-0 flex-col items-end gap-1">
                        <FupBadge fup={p.first_unpaid_premium} maturity={p.maturity_date} marked={p.manual_status} />
                        <PolicyStatusBadge policy={p} />
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState icon={ScrollText} title="No policies linked" className="border-t" />
            )}
          </CardContent>
        </Card>
      </div>
      <FamilyCard customerId={c.id} rootId={rootId} members={familyMembers} policies={(famPolicies ?? []) as unknown as FamilyPolicy[]} />
    </>
  );
}
