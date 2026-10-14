"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import * as Switch from "@radix-ui/react-switch";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge, Input } from "@/components/ui/primitives";
import { cn } from "@/lib/utils/cn";
import { formatDate, formatDateTime } from "@/lib/utils/format";
import { setPortalAccessAction } from "@/app/(admin)/portal-access/actions";

export interface PortalRow {
  id: string;
  full_name: string;
  date_of_birth: string | null;
  email: string | null;
  portal_enabled: boolean;
  policy_count: number;
  last_login: string | null;
}

export function PortalAccessRow({ c }: { c: PortalRow }) {
  const router = useRouter();
  const [email, setEmail] = useState(c.email ?? "");
  const [pending, start] = useTransition();
  const dirty = email.trim().toLowerCase() !== (c.email ?? "");

  const save = (enabled: boolean) =>
    start(async () => {
      const res = await setPortalAccessAction({ customerId: c.id, enabled, email });
      if (!res.ok) toast.error(res.error);
      else {
        toast.success(enabled ? `Portal access enabled for ${c.full_name}` : `Portal access disabled for ${c.full_name}`);
        router.refresh();
      }
    });

  const missing = !c.date_of_birth ? "No DOB" : c.policy_count === 0 ? "No policies" : null;

  return (
    <li className="flex flex-col gap-3 px-4 py-3 md:flex-row md:items-center md:px-5">
      <div className="min-w-0 md:w-64">
        <Link href={`/customers/${c.id}`} className="font-medium hover:underline">
          {c.full_name}
        </Link>
        <p className="text-xs text-muted-foreground">
          DOB {formatDate(c.date_of_birth)} · {c.policy_count} {c.policy_count === 1 ? "policy" : "policies"}
          {c.last_login && ` · last login ${formatDateTime(c.last_login)}`}
        </p>
        {missing && (
          <Badge variant="warning" className="mt-1">
            {missing}
          </Badge>
        )}
      </div>
      <div className="flex flex-1 items-center gap-2">
        <Input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Customer's verified email"
          aria-label={`Email for ${c.full_name}`}
          className="min-w-0"
        />
        {dirty && c.portal_enabled && (
          <Button size="sm" variant="outline" disabled={pending} onClick={() => save(true)}>
            Save
          </Button>
        )}
      </div>
      <label className="flex items-center gap-2 text-sm">
        {pending && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
        <Switch.Root
          checked={c.portal_enabled}
          disabled={pending || (!c.portal_enabled && (!!missing || !email))}
          onCheckedChange={(v) => save(v)}
          className={cn(
            "relative h-6 w-11 shrink-0 rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50",
            c.portal_enabled ? "bg-success" : "bg-input",
          )}
          aria-label={`Portal access for ${c.full_name}`}
        >
          <Switch.Thumb className="block h-5 w-5 translate-x-0.5 rounded-full bg-white shadow transition-transform data-[state=checked]:translate-x-[22px]" />
        </Switch.Root>
        <span className="w-16">{c.portal_enabled ? "Enabled" : "Off"}</span>
      </label>
    </li>
  );
}
