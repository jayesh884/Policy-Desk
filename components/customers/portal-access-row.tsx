"use client";
import { isQueued, runOrQueue, toastQueued } from "@/lib/offline/outbox";

import { useSafeTransition } from "@/lib/hooks/use-safe-transition";

import Link from "next/link";
import { useRouter } from "next/navigation";
import * as Switch from "@radix-ui/react-switch";
import { CheckCheck, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";
import { cn } from "@/lib/utils/cn";
import { formatDate, formatDateTime } from "@/lib/utils/format";
import { enableAllPortalAccessAction } from "@/app/(admin)/portal-access/actions";

export interface PortalRow {
  id: string;
  full_name: string;
  date_of_birth: string | null;
  mobile_number: string | null;
  portal_enabled: boolean;
  policy_count: number;
  last_login: string | null;
}

export function PortalAccessRow({ c }: { c: PortalRow }) {
  const router = useRouter();
  const [pending, start] = useSafeTransition();
  const missing = !c.date_of_birth ? "No DOB" : c.policy_count === 0 ? "No policies" : null;

  const save = (enabled: boolean) =>
    start(async () => {
      const res = await runOrQueue("setPortalAccess", `Portal access for ${c.full_name}`, c.id, enabled);
      if (isQueued(res)) return toastQueued();
      if (!res.ok) toast.error(res.error);
      else {
        toast.success(enabled ? `Portal access enabled for ${c.full_name}` : `Portal access disabled for ${c.full_name}`);
        router.refresh();
      }
    });

  return (
    <li className="flex items-center gap-3 px-4 py-3 md:px-5">
      <div className="min-w-0 flex-1">
        <Link href={`/customers/${c.id}`} className="font-medium text-slate-900 hover:underline">
          {c.full_name}
        </Link>
        <p className="text-xs text-slate-500">
          DOB {formatDate(c.date_of_birth)} · {c.policy_count} {c.policy_count === 1 ? "policy" : "policies"}
          {c.mobile_number && ` · ${c.mobile_number}`}
          {c.last_login && ` · last login ${formatDateTime(c.last_login)}`}
        </p>
        {missing && (
          <Badge variant="warning" className="mt-1">
            {missing}
          </Badge>
        )}
      </div>
      <label className="flex shrink-0 items-center gap-2 text-sm">
        {pending && <Loader2 className="h-4 w-4 animate-spin text-slate-400" />}
        <Switch.Root
          checked={c.portal_enabled}
          disabled={pending || (!c.portal_enabled && !!missing)}
          onCheckedChange={(v) => save(v)}
          className={cn(
            "relative h-6 w-11 shrink-0 rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50",
            c.portal_enabled ? "bg-success" : "bg-slate-300",
          )}
          aria-label={`Portal access for ${c.full_name}`}
        >
          <Switch.Thumb className="block h-5 w-5 translate-x-0.5 rounded-full bg-white shadow transition-transform data-[state=checked]:translate-x-[22px]" />
        </Switch.Root>
        <span className="hidden w-14 text-slate-600 sm:inline">{c.portal_enabled ? "Enabled" : "Off"}</span>
      </label>
    </li>
  );
}

export function EnableAllButton({ eligible }: { eligible: number }) {
  const router = useRouter();
  const [pending, start] = useSafeTransition();
  return (
    <ConfirmDialog
      title="Enable portal access for all customers?"
      description={`${eligible} active customers with a date of birth and at least one policy will be able to sign in with their policy number and date of birth.`}
      confirmLabel="Enable for all"
      disabled={pending || eligible === 0}
      onConfirm={() =>
        start(async () => {
          const res = await enableAllPortalAccessAction();
          if (!res.ok) toast.error(res.error);
          else {
            toast.success(`Portal access enabled for ${res.data?.count ?? 0} customers`);
            router.refresh();
          }
        })
      }
      trigger={
        <Button disabled={pending || eligible === 0}>
          {pending ? <Loader2 className="animate-spin" /> : <CheckCheck />} Enable for all ({eligible})
        </Button>
      }
    />
  );
}
