"use client";

import { useActionState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/primitives";
import { startVerificationAction, type PortalState } from "./actions";

export function StartForm() {
  const [state, action, pending] = useActionState<PortalState, FormData>(startVerificationAction, {});
  return (
    <form action={action} className="space-y-4" autoComplete="off">
      <div className="space-y-1.5">
        <Label htmlFor="policy_number">Policy number</Label>
        <Input id="policy_number" name="policy_number" inputMode="numeric" pattern="[0-9 ]*" maxLength={14} required placeholder="e.g. 875457478" />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="date_of_birth">Date of birth</Label>
        <Input id="date_of_birth" name="date_of_birth" type="date" required max={new Date().toISOString().slice(0, 10)} />
      </div>
      {state.error && (
        <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          {state.error}
        </p>
      )}
      <Button type="submit" className="w-full" size="lg" disabled={pending}>
        {pending && <Loader2 className="animate-spin" />} Continue
      </Button>
    </form>
  );
}
