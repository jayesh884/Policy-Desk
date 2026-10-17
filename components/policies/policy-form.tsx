"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/primitives";
import { Select } from "@/components/ui/select";
import { DatePicker, MonthPicker } from "@/components/ui/date-picker";
import { policySchema, type PolicyInput } from "@/lib/validations/policy";
import { PAYMENT_MODES } from "@/lib/utils/normalize";
import { createPolicyAction, updatePolicyAction } from "@/app/(admin)/policies/actions";
import { CustomerPicker, type PickedCustomer } from "@/components/customers/customer-picker";

export function PolicyForm({
  policyId,
  defaults,
  customer,
  agencyCodes,
}: {
  policyId?: string;
  defaults?: Partial<PolicyInput>;
  customer?: PickedCustomer | null;
  agencyCodes: string[];
}) {
  const router = useRouter();
  const [picked, setPicked] = useState<PickedCustomer | null>(customer ?? null);
  const {
    register,
    control,
    handleSubmit,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<PolicyInput>({
    resolver: zodResolver(policySchema) as never,
    defaultValues: {
      agency_code: agencyCodes[0] ?? "",
      policy_number: "",
      policyholder_name: customer?.full_name ?? "",
      fup_month: "",
      sum_assured: "",
      plan_term_premium_term: "",
      date_of_commencement: "",
      maturity_date: "",
      payment_mode: "",
      premium_amount: "",
      policy_status: "",
      reason: "",
      ...defaults,
    },
  });

  const submit = handleSubmit(async () => {
    // Send the raw inputs; the server parses them with the same schema.
    const input = { ...getValues(), customer_id: picked?.id ?? "" } as PolicyInput;
    const res = policyId ? await updatePolicyAction(policyId, input) : await createPolicyAction(input);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success(policyId ? "Policy updated" : "Policy created");
    router.push(`/policies/${policyId ?? (res.data as { id: string }).id}`);
    router.refresh();
  });

  const err = (k: keyof PolicyInput) =>
    errors[k] ? <p className="text-xs text-destructive">{String(errors[k]?.message)}</p> : null;

  return (
    <form onSubmit={submit} className="grid gap-4 md:grid-cols-2" noValidate>
      <div className="space-y-1.5">
        <Label htmlFor="agency_code">Agency code *</Label>
        <Input id="agency_code" list="agency-codes" readOnly={!!policyId} {...register("agency_code")} />
        <datalist id="agency-codes">
          {agencyCodes.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
        {err("agency_code")}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="policy_number">Policy number *</Label>
        <Input id="policy_number" inputMode="numeric" readOnly={!!policyId} {...register("policy_number")} />
        {err("policy_number")}
      </div>
      <div className="space-y-1.5 md:col-span-2">
        <Label htmlFor="policyholder_name">Policyholder name *</Label>
        <Input id="policyholder_name" {...register("policyholder_name")} />
        {err("policyholder_name")}
      </div>
      <div className="space-y-1.5 md:col-span-2">
        <Label>Customer</Label>
        <CustomerPicker value={picked} onChange={setPicked} />
        <p className="text-xs text-muted-foreground">Optional. Policies can be linked to a customer later.</p>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="fup_month">F.U.P. (month)</Label>
        <Controller
          control={control}
          name="fup_month"
          render={({ field }) => <MonthPicker id="fup_month" value={(field.value as string) ?? ""} onChange={field.onChange} />}
        />
        {err("fup_month")}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="date_of_commencement">Date of commencement</Label>
        <Controller
          control={control}
          name="date_of_commencement"
          render={({ field }) => <DatePicker id="date_of_commencement" value={(field.value as string) ?? ""} onChange={field.onChange} />}
        />
        {err("date_of_commencement")}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="maturity_date">Maturity date</Label>
        <Controller
          control={control}
          name="maturity_date"
          render={({ field }) => <DatePicker id="maturity_date" value={(field.value as string) ?? ""} onChange={field.onChange} />}
        />
        <p className="text-xs text-muted-foreground">Leave empty to use D.O.C. + policy term.</p>
        {err("maturity_date")}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="plan_term_premium_term">Plan/T/PT</Label>
        <Input id="plan_term_premium_term" placeholder="834/24/19" {...register("plan_term_premium_term")} />
        {err("plan_term_premium_term")}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="sum_assured">Sum assured (₹)</Label>
        <Input id="sum_assured" inputMode="decimal" {...register("sum_assured")} />
        {err("sum_assured")}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="payment_mode">Mode</Label>
        <Controller
          control={control}
          name="payment_mode"
          render={({ field }) => (
            <Select
              id="payment_mode"
              value={(field.value as string) ?? ""}
              onValueChange={field.onChange}
              options={PAYMENT_MODES.map((m) => ({ value: m, label: m }))}
              emptyLabel="— Not set"
              placeholder="— Not set"
            />
          )}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="premium_amount">Premium (₹)</Label>
        <Input id="premium_amount" inputMode="decimal" {...register("premium_amount")} />
        {err("premium_amount")}
      </div>
      <div className="space-y-1.5 md:col-span-2">
        <Label htmlFor="policy_status">Status (optional)</Label>
        <Input id="policy_status" placeholder="Only if confirmed from LIC" {...register("policy_status")} />
      </div>
      <div className="space-y-1.5 md:col-span-2">
        <Label htmlFor="reason">{policyId ? "Reason for correction *" : "Note"}</Label>
        <Input id="reason" placeholder={policyId ? "e.g. Corrected premium from LIC receipt" : "Optional"} {...register("reason")} />
      </div>
      <div className="flex gap-2 md:col-span-2">
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting && <Loader2 className="animate-spin" />}
          {policyId ? "Save correction" : "Create policy"}
        </Button>
        <Button type="button" variant="outline" onClick={() => router.back()}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
