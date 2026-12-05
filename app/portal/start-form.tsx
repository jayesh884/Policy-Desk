"use client";

import { useActionState } from "react";
import { CalendarDays, Hash, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/primitives";
import { PORTAL_DICT, type Lang } from "@/lib/i18n/portal";
import { DatePicker } from "@/components/ui/date-picker";

const LOCALE: Record<Lang, string> = { en: "en-IN", hi: "hi-IN", gu: "gu-IN" };
import { customerLoginAction, type PortalState } from "./actions";

export function StartForm({ lang }: { lang: Lang }) {
  const t = PORTAL_DICT[lang];
  const [state, action, pending] = useActionState<PortalState, FormData>(customerLoginAction, {});
  return (
    <form action={action} className="space-y-4" autoComplete="off">
      <div className="space-y-1.5">
        <Label htmlFor="policy_number" className="text-stone-700">
          {t.policyNumber}
        </Label>
        <div className="relative">
          <Hash className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
          <Input
            id="policy_number"
            name="policy_number"
            inputMode="numeric"
            pattern="[0-9 ]*"
            maxLength={14}
            required
            placeholder="e.g. 875457478"
            className="h-12 rounded-xl pl-9 text-base md:h-12"
          />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="date_of_birth" className="text-stone-700">
          {t.dob}
        </Label>
        <DatePicker
          id="date_of_birth"
          name="date_of_birth"
          required
          startOnYears
          max={new Date().toISOString().slice(0, 10)}
          locale={LOCALE[lang]}
          todayLabel={t.today}
          clearLabel={t.clear}
          placeholder={t.datePlaceholder}
          icon={<CalendarDays className="h-4 w-4" />}
          inputClassName="h-11 md:h-10"
        />
      </div>
      {state.error && (
        <p role="alert" className="rounded-lg border border-rose-100 bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700">
          {t[state.error]}
        </p>
      )}
      <Button type="submit" className="h-12 w-full rounded-full text-base" size="lg" disabled={pending}>
        {pending && <Loader2 className="animate-spin" />} {pending ? t.checking : t.viewMyPolicies}
      </Button>
    </form>
  );
}
