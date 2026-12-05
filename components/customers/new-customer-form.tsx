"use client";

import { useSafeTransition } from "@/lib/hooks/use-safe-transition";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, ScrollText, UserRound } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/primitives";
import { Select } from "@/components/ui/select";
import { DatePicker, MonthPicker } from "@/components/ui/date-picker";
import { PAYMENT_MODES } from "@/lib/utils/normalize";
import { planName } from "@/lib/lic-plans";
import { createCustomerWithPolicyAction } from "@/app/(admin)/policies/actions";

/** Add customer with all details: profile + first policy. Required: name, DOB, policy number. */
export function NewCustomerForm({ agencyCodes }: { agencyCodes: string[] }) {
  const router = useRouter();
  const [saving, start] = useSafeTransition();
  const [agency, setAgency] = useState(agencyCodes[0] ?? "");
  const [mode, setMode] = useState("");
  const [planTerm, setPlanTerm] = useState("");
  const plan = planName({ plan_term_premium_term: planTerm });

  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const s = (k: string) => String(f.get(k) ?? "").trim();
    start(async () => {
      const res = await createCustomerWithPolicyAction({
        customer: {
          full_name: s("full_name"),
          date_of_birth: s("date_of_birth"),
          mobile_number: s("mobile_number"),
          email: s("email"),
          address: s("address"),
          is_active: true,
        },
        policy: {
          agency_code: agency,
          policy_number: s("policy_number"),
          policyholder_name: s("full_name"),
          plan_term_premium_term: planTerm,
          date_of_commencement: s("date_of_commencement"),
          maturity_date: s("maturity_date"),
          payment_mode: mode,
          premium_amount: s("premium_amount"),
          sum_assured: s("sum_assured"),
          fup_month: s("fup_month"),
          policy_status: "",
          reason: s("note"),
        },
      });
      if (!res.ok) {
        toast.error(res.error, { duration: 8000 });
        return;
      }
      toast.success(res.data!.reused ? "Policy added to the existing customer with the same name and DOB" : "Customer and policy created");
      router.push(`/customers/${res.data!.customerId}`);
      router.refresh();
    });
  };

  const section = (icon: React.ReactNode, title: string, hint: string) => (
    <div className="flex items-center gap-3 md:col-span-2">
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">{icon}</span>
      <div>
        <p className="font-semibold text-slate-900">{title}</p>
        <p className="text-xs text-muted-foreground">{hint}</p>
      </div>
    </div>
  );

  return (
    <form onSubmit={onSubmit} className="grid gap-4 md:grid-cols-2" noValidate>
      {section(<UserRound className="h-[18px] w-[18px]" />, "Customer details", "Fields marked * are required")}
      <div className="space-y-1.5 md:col-span-2">
        <Label htmlFor="full_name">Full name *</Label>
        <Input id="full_name" name="full_name" required autoComplete="off" />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="date_of_birth">Date of birth *</Label>
        <DatePicker id="date_of_birth" name="date_of_birth" required startOnYears max={new Date().toISOString().slice(0, 10)} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="mobile_number">Mobile number</Label>
        <Input id="mobile_number" name="mobile_number" inputMode="numeric" placeholder="10-digit mobile" />
      </div>
      <div className="space-y-1.5 md:col-span-2">
        <Label htmlFor="email">Email</Label>
        <Input id="email" name="email" type="email" />
      </div>
      <div className="space-y-1.5 md:col-span-2">
        <Label htmlFor="address">Address</Label>
        <Textarea id="address" name="address" rows={2} />
      </div>

      <div className="mt-2 border-t pt-5 md:col-span-2" />
      {section(<ScrollText className="h-[18px] w-[18px]" />, "Policy details", "Policy number is required; the rest can be filled later")}
      <div className="space-y-1.5">
        <Label htmlFor="agency_code">Agency code *</Label>
        <Select id="agency_code" value={agency} onValueChange={setAgency} options={agencyCodes.map((c) => ({ value: c, label: c }))} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="policy_number">Policy number *</Label>
        <Input id="policy_number" name="policy_number" inputMode="numeric" required placeholder="e.g. 875467271" />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="plan_term_premium_term">Plan / Term / PPT</Label>
        <Input
          id="plan_term_premium_term"
          value={planTerm}
          onChange={(e) => setPlanTerm(e.target.value)}
          placeholder="e.g. 936/21/15"
        />
        {plan && <p className="text-xs font-medium text-indigo-600">{plan}</p>}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="payment_mode">Mode</Label>
        <Select
          id="payment_mode"
          value={mode}
          onValueChange={setMode}
          options={PAYMENT_MODES.map((m) => ({ value: m, label: m }))}
          emptyLabel="— Not set"
          placeholder="— Not set"
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="date_of_commencement">Date of commencement</Label>
        <DatePicker id="date_of_commencement" name="date_of_commencement" />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="maturity_date">Maturity date</Label>
        <DatePicker id="maturity_date" name="maturity_date" />
        <p className="text-xs text-muted-foreground">Empty = D.O.C. + term</p>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="premium_amount">Premium (₹)</Label>
        <Input id="premium_amount" name="premium_amount" inputMode="decimal" />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="sum_assured">Sum assured (₹)</Label>
        <Input id="sum_assured" name="sum_assured" inputMode="decimal" />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="fup_month">F.U.P. (first unpaid premium month)</Label>
        <MonthPicker id="fup_month" name="fup_month" />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="note">Note</Label>
        <Input id="note" name="note" placeholder="Optional" />
      </div>
      <div className="flex gap-2 md:col-span-2">
        <Button type="submit" disabled={saving}>
          {saving && <Loader2 className="animate-spin" />} Save customer & policy
        </Button>
        <Button type="button" variant="outline" onClick={() => router.back()}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
