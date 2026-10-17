"use client";

import { useRouter } from "next/navigation";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/primitives";
import { customerSchema, type CustomerInput } from "@/lib/validations/customer";
import { DatePicker } from "@/components/ui/date-picker";
import { createCustomerAction, updateCustomerAction } from "@/app/(admin)/customers/actions";

export function CustomerForm({ customerId, defaults }: { customerId?: string; defaults?: Partial<CustomerInput> }) {
  const router = useRouter();
  const {
    register,
    control,
    handleSubmit,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<CustomerInput>({
    resolver: zodResolver(customerSchema) as never,
    defaultValues: {
      full_name: "",
      date_of_birth: "",
      mobile_number: "",
      email: "",
      address: "",
      is_active: true,
      ...defaults,
    },
  });

  const onSubmit = async () => {
    // Raw inputs; the server validates them with the same schema.
    const input = getValues();
    const res = customerId ? await updateCustomerAction(customerId, input) : await createCustomerAction(input);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success(customerId ? "Customer updated" : "Customer created");
    router.push(`/customers/${customerId ?? (res.data as { id: string }).id}`);
    router.refresh();
  };

  const err = (k: keyof CustomerInput) =>
    errors[k] ? <p className="text-xs text-destructive">{String(errors[k]?.message)}</p> : null;

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="grid gap-4 md:grid-cols-2" noValidate>
      <div className="space-y-1.5 md:col-span-2">
        <Label htmlFor="full_name">Full name *</Label>
        <Input id="full_name" {...register("full_name")} aria-invalid={!!errors.full_name} />
        {err("full_name")}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="date_of_birth">Date of birth</Label>
        <Controller
          control={control}
          name="date_of_birth"
          render={({ field }) => (
            <DatePicker
              id="date_of_birth"
              value={(field.value as string) ?? ""}
              onChange={field.onChange}
              startOnYears
              max={new Date().toISOString().slice(0, 10)}
            />
          )}
        />
        {err("date_of_birth")}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="mobile_number">Mobile number</Label>
        <Input id="mobile_number" inputMode="numeric" {...register("mobile_number")} aria-invalid={!!errors.mobile_number} />
        {err("mobile_number")}
      </div>
      <div className="space-y-1.5 md:col-span-2">
        <Label htmlFor="email">Email</Label>
        <Input id="email" type="email" {...register("email")} aria-invalid={!!errors.email} />
        {err("email")}
      </div>
      <div className="space-y-1.5 md:col-span-2">
        <Label htmlFor="address">Address</Label>
        <Textarea id="address" rows={3} {...register("address")} />
        {err("address")}
      </div>
      <label className="flex items-center gap-2 text-sm md:col-span-2">
        <input type="checkbox" className="h-4 w-4 rounded border-input" {...register("is_active")} />
        Active customer
      </label>
      <div className="flex gap-2 md:col-span-2">
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting && <Loader2 className="animate-spin" />}
          {customerId ? "Save changes" : "Create customer"}
        </Button>
        <Button type="button" variant="outline" onClick={() => router.back()}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
