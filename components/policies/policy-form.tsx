"use client";

import { useEffect, useRef, useState } from "react";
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
import { createPolicyAction } from "@/app/(admin)/policies/actions";
import { CustomerPicker, type PickedCustomer } from "@/components/customers/customer-picker";
import { useFormDraft } from "@/lib/offline/draft";
import { isNetworkError, isQueued, runOrQueue } from "@/lib/offline/outbox";
import { reportActionError } from "@/lib/hooks/use-safe-transition";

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
    watch,
    reset,
    setValue,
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
      maturity_amount: "",
      age100_benefit: "",
      last_premium_date: "",
      nominee_name: "",
      nominee_relation: "",
      nominee_age: "",
      contact_mobile: customer?.mobile_number ?? "",
      contact_email: customer?.email ?? "",
      ...defaults,
    },
  });

  // Picking another customer shows that customer's contact details.
  const firstPick = useRef(picked?.id ?? null);
  useEffect(() => {
    if ((picked?.id ?? null) === firstPick.current) return;
    firstPick.current = picked?.id ?? null;
    setValue("contact_mobile", picked?.mobile_number ?? "");
    setValue("contact_email", picked?.email ?? "");
  }, [picked, setValue]);

  const clearDraft = useFormDraft(`policy:${policyId ?? "new"}`, watch, reset);

  const submit = handleSubmit(async () => {
    // Send the raw inputs; the server parses them with the same schema.
    const input = { ...getValues(), customer_id: picked?.id ?? "" } as PolicyInput;
    try {
      const res = policyId
        ? await runOrQueue("updatePolicy", `Edit policy ${input.policy_number}`, policyId, input)
        : await createPolicyAction(input);
      if (isQueued(res)) {
        clearDraft();
        toast.info("No internet. The change is saved on this phone and will sync automatically.", { duration: 8000 });
        return;
      }
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      clearDraft();
      toast.success(policyId ? "Policy updated" : "Policy created");
      router.push(`/policies/${policyId ?? (res.data as { id: string }).id}`);
      router.refresh();
    } catch (e) {
      if (isNetworkError(e)) toast.error("No internet. The policy was not created yet; what you typed is kept on this phone. Try again when online.", { duration: 10000 });
      else reportActionError(e);
    }
  });

  const err = (k: keyof PolicyInput) =>
    errors[k] ? <p className="text-xs text-destructive">{String(errors[k]?.message)}</p> : null;

  return (
    <form onSubmit={submit} className="grid gap-4 md:grid-cols-2" noValidate>
      <div className="space-y-1.5">
        <Label htmlFor="agency_code">Agency code *</Label>
        <Input id="agency_code" list="agency-codes" {...register("agency_code")} />
        <datalist id="agency-codes">
          {agencyCodes.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
        {err("agency_code")}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="policy_number">Policy number *</Label>
        <Input id="policy_number" inputMode="numeric" {...register("policy_number")} />
        {err("policy_number")}
      </div>
      {policyId && (
        <p className="-mt-2 text-xs text-amber-700 md:col-span-2">
          Change the agency code or policy number only to fix a typo. The number must not belong to another policy; due-list and commission rows move with it.
        </p>
      )}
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
      {policyId && (
        <>
          <div className="space-y-1.5">
            <Label htmlFor="contact_mobile">Mobile number</Label>
            <Input id="contact_mobile" type="tel" inputMode="tel" disabled={!picked} placeholder="10-digit mobile" {...register("contact_mobile")} />
            {err("contact_mobile")}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="contact_email">Email</Label>
            <Input id="contact_email" type="email" inputMode="email" disabled={!picked} placeholder="name@example.com" {...register("contact_email")} />
            {err("contact_email")}
          </div>
          <p className="-mt-2 text-xs text-muted-foreground md:col-span-2">
            {picked ? "Saved on the customer, so it changes on all of their policies." : "Link a customer above to add a mobile number and email."}
          </p>
        </>
      )}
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
      <p className="mt-2 border-t pt-4 text-sm font-semibold text-slate-900 md:col-span-2">Benefits & nominee</p>
      <div className="space-y-1.5">
        <Label htmlFor="maturity_amount">Maturity amount (₹, approx.)</Label>
        <Input id="maturity_amount" inputMode="decimal" {...register("maturity_amount")} />
        {err("maturity_amount")}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="age100_benefit">On age 100 (₹)</Label>
        <Input id="age100_benefit" inputMode="decimal" placeholder="Whole-life plans only" {...register("age100_benefit")} />
        {err("age100_benefit")}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="last_premium_date">Last premium due</Label>
        <Controller
          control={control}
          name="last_premium_date"
          render={({ field }) => <DatePicker id="last_premium_date" value={(field.value as string) ?? ""} onChange={field.onChange} />}
        />
        {err("last_premium_date")}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="nominee_name">Nominee name</Label>
        <Input id="nominee_name" {...register("nominee_name")} />
        {err("nominee_name")}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="nominee_relation">Nominee relation</Label>
        <Input id="nominee_relation" placeholder="e.g. Wife, Son" {...register("nominee_relation")} />
        {err("nominee_relation")}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="nominee_age">Nominee age (years)</Label>
        <Input id="nominee_age" inputMode="numeric" {...register("nominee_age")} />
        {err("nominee_age")}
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
