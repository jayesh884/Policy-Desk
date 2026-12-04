import Link from "next/link";
import { cn } from "@/lib/utils/cn";
import { notFound } from "next/navigation";
import { CalendarClock, Cake, IndianRupee, Mail, MapPin, Pencil, Phone, ScrollText, ShieldCheck, ShieldOff, Umbrella, type LucideIcon } from "lucide-react";
import { requireAdmin } from "@/lib/auth/admin";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardContent, CardHeader, CardTitle } from "@/components/ui/primitives";
import { EmptyState, PageHeader } from "@/components/ui/misc";
import { FupBadge } from "@/components/policies/fup-badge";
import { MergeCustomerDialog } from "@/components/customers/merge-dialog";
import { FamilyCard, type FamilyMember, type FamilyPolicy } from "@/components/customers/family-card";
import { currentMonthIso, formatDate, formatINR } from "@/lib/utils/format";
import { dueDateFromFup } from "@/lib/utils/normalize";
import { hasPremiumDue, policyStatus, todayIst, type PolicyStatusCode } from "@/lib/utils/policy-status";
import { ShareActions } from "@/components/share-actions";
import { VALUE_POLICY_COLS, pdfExtras, type ValuePolicyFields } from "@/lib/policy-values";
import { loadValueEntries } from "@/lib/services/policy-values-data";
import { CopyButton } from "@/components/copy-button";
import { PolicyStatusBadge } from "@/components/policies/policy-status-badge";
import { planName } from "@/lib/lic-plans";
import { customerShareText, whatsappLink, type SharePolicy } from "@/lib/services/share-text";

export const metadata = { title: "Customer" };

/* Colourful accents for this page (blue / teal / amber / rose stay coloured in the mono theme). */
const PER_YEAR: Record<string, number> = { Monthly: 12, SSS: 12, Quarterly: 4, "Half-Yearly": 2, Yearly: 1 };
const ROW_ACCENT: Record<PolicyStatusCode, string> = {
  INFORCE: "bg-emerald-500",
  GRACE: "bg-amber-500",
  LAPSED: "bg-rose-500",
  PAID_UP: "bg-orange-500",
  CLOSED: "bg-neutral-400",
  FULLY_PAID: "bg-teal-500",
  MATURED: "bg-blue-500",
  UNKNOWN: "bg-neutral-300",
  SURRENDERED: "bg-red-500",
  FP_CHEQUE_DISHONOUR: "bg-red-500",
  DEATH_CLAIM: "bg-red-500",
  MARKED_CLOSED: "bg-red-500",
};
const ROW_ICON: Record<PolicyStatusCode, string> = {
  INFORCE: "bg-emerald-50 text-emerald-600 ring-emerald-100",
  GRACE: "bg-amber-50 text-amber-600 ring-amber-100",
  LAPSED: "bg-rose-50 text-rose-600 ring-rose-100",
  PAID_UP: "bg-orange-50 text-orange-600 ring-orange-100",
  CLOSED: "bg-neutral-100 text-neutral-500 ring-neutral-200",
  FULLY_PAID: "bg-teal-50 text-teal-600 ring-teal-100",
  MATURED: "bg-blue-50 text-blue-600 ring-blue-100",
  UNKNOWN: "bg-neutral-100 text-neutral-500 ring-neutral-200",
  SURRENDERED: "bg-red-100 text-red-600 ring-red-200",
  FP_CHEQUE_DISHONOUR: "bg-red-100 text-red-600 ring-red-200",
  DEATH_CLAIM: "bg-red-100 text-red-600 ring-red-200",
  MARKED_CLOSED: "bg-red-100 text-red-600 ring-red-200",
};

function SummaryTile({ icon: Icon, label, value, hint, tone }: { icon: LucideIcon; label: string; value: string; hint?: string; tone: string }) {
  return (
    <div className={cn("relative overflow-hidden rounded-xl p-4 text-white shadow-[0_10px_24px_-14px_rgb(0_0_0/0.45)]", tone)}>
      <Icon aria-hidden className="absolute -right-3 -top-3 h-20 w-20 opacity-15" />
      <p className="relative flex items-center gap-1.5 text-xs font-medium text-white/85">
        <Icon className="h-3.5 w-3.5" /> {label}
      </p>
      <p className="tabular relative mt-2 text-xl font-semibold tracking-[-0.02em] sm:text-2xl">{value}</p>
      {hint && <p className="relative mt-0.5 truncate text-xs text-white/80">{hint}</p>}
    </div>
  );
}

function ContactRow({ icon: Icon, label, tone, children }: { icon: LucideIcon; label: string; tone: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-3">
      <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ring-1", tone)}>
        <Icon className="h-4 w-4" />
      </span>
      <div className="min-w-0">
        <dt className="text-xs font-medium text-neutral-500">{label}</dt>
        <dd className="mt-0.5 break-words text-sm font-medium text-neutral-950">{children}</dd>
      </div>
    </div>
  );
}

function ageOn(dob: string | null, today: string): number | null {
  if (!dob) return null;
  let age = Number(today.slice(0, 4)) - Number(dob.slice(0, 4));
  if (today.slice(5) < dob.slice(5)) age--;
  return age >= 0 ? age : null;
}

export default async function CustomerDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { supabase } = await requireAdmin();

  const [{ data: c }, { data: policies }] = await Promise.all([
    supabase.from("customers").select("*").eq("id", id).maybeSingle(),
    supabase
      .from("policies")
      .select(
        `id, policy_number, agency_code, policyholder_name, plan_term_premium_term, plan_number, premium_paying_term, sum_assured, payment_mode, premium_amount, first_unpaid_premium, date_of_commencement, maturity_date, policy_status, manual_status, ${VALUE_POLICY_COLS}`,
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
        .select(`id, policy_number, policyholder_name, customer_id, premium_amount, sum_assured, first_unpaid_premium, payment_mode, date_of_commencement, premium_paying_term, maturity_date, policy_status, manual_status, plan_number, plan_term_premium_term, ${VALUE_POLICY_COLS}`)
        .in("customer_id", famIds)
        .order("policyholder_name")
    : { data: [] };
  // Maturity / bonus / surrender / loan present: the PDF buttons ask which ones to print.
  const ownPolicies = (policies ?? []) as unknown as (ValuePolicyFields & { id: string })[];
  const famValuePolicies = (famPolicies ?? []) as unknown as (ValuePolicyFields & { id: string })[];
  const valueEntries = await loadValueEntries(supabase, [...new Set([...ownPolicies, ...famValuePolicies].map((p) => p.id))]);
  const ownExtras = pdfExtras(ownPolicies, valueEntries);
  const familyExtras = pdfExtras(famValuePolicies, valueEntries);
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
  // Summary tiles: premiums only for policies that still have a premium due.
  const today = todayIst();
  const live = (policies ?? []).filter((p) => hasPremiumDue(p, today));
  const yearlyPremium = live.reduce((a, p) => a + Number(p.premium_amount ?? 0) * (PER_YEAR[p.payment_mode ?? ""] ?? 0), 0);
  const nextDue = live
    .filter((p) => p.first_unpaid_premium && p.first_unpaid_premium >= currentMonthIso())
    .map((p) => dueDateFromFup(p.first_unpaid_premium, p.date_of_commencement))
    .filter((d): d is string => !!d)
    .sort()[0];
  const age = ageOn(c.date_of_birth, today);
  const initials = c.full_name.split(/\s+/).filter(Boolean).slice(0, 2).map((w: string) => w[0]).join("").toUpperCase();
  const shareText = customerShareText(c, (policies ?? []) as SharePolicy[]);

  return (
    <>
      <PageHeader
        title={
          <span className="flex items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-blue-500 via-teal-500 to-emerald-500 text-base font-semibold text-white shadow-[0_8px_20px_-8px_rgb(20_184_166/0.7)] md:h-12 md:w-12">
              {initials}
            </span>
            <span className="min-w-0">{c.full_name}</span>
          </span>
        }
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
            <ShareActions text={shareText} whatsappHref={whatsappLink(shareText, c.mobile_number)} pdfHref={`/customers/${c.id}/export`} pdfExtras={ownExtras} />
            <MergeCustomerDialog sourceId={c.id} sourceName={c.full_name} sourceDob={c.date_of_birth} />
            <Button asChild>
              <Link href={`/customers/${c.id}/edit`}>
                <Pencil /> Edit
              </Link>
            </Button>
          </>
        }
      />

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <SummaryTile icon={ScrollText} label="Policies" value={String(policies?.length ?? 0)} hint={`${live.length} with premium due`} tone="bg-gradient-to-br from-blue-500 to-blue-600" />
        <SummaryTile icon={Umbrella} label="Total sum assured" value={formatINR(totalSA, true)} tone="bg-gradient-to-br from-emerald-500 to-teal-600" />
        <SummaryTile icon={IndianRupee} label="Yearly premium" value={yearlyPremium ? formatINR(yearlyPremium, true) : "—"} tone="bg-gradient-to-br from-amber-500 to-orange-500" />
        <SummaryTile icon={CalendarClock} label="Next due" value={nextDue ? formatDate(nextDue) : "—"} hint={nextDue ? undefined : "No upcoming premium"} tone="bg-gradient-to-br from-rose-500 to-pink-600" />
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="overflow-hidden">
          <div className="h-1.5 bg-gradient-to-r from-blue-500 via-teal-500 to-emerald-500" />
          <CardHeader>
            <CardTitle>Contact details</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid gap-4">
              <ContactRow icon={Cake} label="Date of birth" tone="bg-amber-50 text-amber-600 ring-amber-100">
                {formatDate(c.date_of_birth)}
                {age !== null && <span className="ml-1.5 text-xs font-normal text-neutral-500">({age} yrs)</span>}
              </ContactRow>
              <ContactRow icon={Phone} label="Mobile" tone="bg-blue-50 text-blue-600 ring-blue-100">
                {c.mobile_number ? (
                  <a href={`tel:+91${c.mobile_number}`} className="hover:underline">
                    {c.mobile_number}
                  </a>
                ) : (
                  <span className="text-neutral-400">Not added</span>
                )}
              </ContactRow>
              <ContactRow icon={Mail} label="Email" tone="bg-teal-50 text-teal-600 ring-teal-100">
                {c.email ?? <span className="text-neutral-400">Not added</span>}
              </ContactRow>
              <ContactRow icon={MapPin} label="Address" tone="bg-rose-50 text-rose-600 ring-rose-100">
                {c.address ?? <span className="text-neutral-400">Not added</span>}
              </ContactRow>
            </dl>
            <Button variant="outline" size="sm" className="mt-5 w-full" asChild>
              <Link href={`/portal-access?q=${encodeURIComponent(c.full_name)}`}>Manage portal access</Link>
            </Button>
          </CardContent>
        </Card>

        <Card className="overflow-hidden xl:col-span-2">
          <div className="h-1.5 bg-gradient-to-r from-amber-500 via-rose-500 to-blue-500" />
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
                {policies.map((p) => {
                  const code = policyStatus(p).code;
                  return (
                  <li key={p.id}>
                    <Link
                      href={`/policies/${p.id}`}
                      className={cn(
                        "relative flex items-center gap-3 px-4 py-3 hover:bg-muted/50 md:px-5",
                        p.manual_status && "bg-red-50/80 hover:bg-red-50",
                      )}
                    >
                      <span aria-hidden className={cn("absolute inset-y-2 left-0 w-1 rounded-r-full", ROW_ACCENT[code])} />
                      <div className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ring-1", ROW_ICON[code])}>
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
                  );
                })}
              </ul>
            ) : (
              <EmptyState icon={ScrollText} title="No policies linked" className="border-t" />
            )}
          </CardContent>
        </Card>
      </div>
      <FamilyCard customerId={c.id} rootId={rootId} members={familyMembers} policies={(famPolicies ?? []) as unknown as FamilyPolicy[]} pdfExtras={familyExtras} />
    </>
  );
}
