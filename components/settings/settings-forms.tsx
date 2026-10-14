"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Mail, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge, Input, Label } from "@/components/ui/primitives";
import {
  changePasswordAction,
  saveAgencyCodeAction,
  sendTestEmailAction,
  updateProfileAction,
} from "@/app/(admin)/settings/actions";

function useAction() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, success: string, after?: () => void) =>
    start(async () => {
      const res = await fn();
      if (!res.ok) toast.error(res.error);
      else {
        toast.success(success);
        after?.();
        router.refresh();
      }
    });
  return { pending, run };
}

export function AgencyCodes({ codes }: { codes: { code: string; label: string; is_active: boolean }[] }) {
  const { pending, run } = useAction();
  const [code, setCode] = useState("");
  const [label, setLabel] = useState("");
  return (
    <div className="space-y-4">
      <ul className="divide-y rounded-md border">
        {codes.length === 0 && <li className="px-3 py-3 text-sm text-muted-foreground">No agency codes yet. They are added automatically on import.</li>}
        {codes.map((c) => (
          <li key={c.code} className="flex items-center gap-3 px-3 py-2.5 text-sm">
            <span className="tabular font-medium">{c.code}</span>
            <span className="flex-1 truncate text-muted-foreground">{c.label || "—"}</span>
            {c.is_active ? <Badge variant="success">Active</Badge> : <Badge variant="neutral">Inactive</Badge>}
            <Button
              size="sm"
              variant="ghost"
              disabled={pending}
              onClick={() => run(() => saveAgencyCodeAction({ ...c, is_active: !c.is_active }), "Agency code updated")}
            >
              {c.is_active ? "Deactivate" : "Activate"}
            </Button>
          </li>
        ))}
      </ul>
      <div className="grid gap-2 sm:grid-cols-[1fr_2fr_auto]">
        <Input value={code} onChange={(e) => setCode(e.target.value)} placeholder="Code e.g. 0247287J" aria-label="Agency code" />
        <Input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Label (optional)" aria-label="Label" />
        <Button
          disabled={pending || !code}
          onClick={() =>
            run(() => saveAgencyCodeAction({ code, label, is_active: true }), "Agency code saved", () => {
              setCode("");
              setLabel("");
            })
          }
        >
          <Plus /> Add
        </Button>
      </div>
    </div>
  );
}

export function ProfileForm({ name, email }: { name: string; email: string }) {
  const { pending, run } = useAction();
  const [fullName, setFullName] = useState(name);
  const [pw, setPw] = useState("");
  return (
    <div className="space-y-5">
      <div className="space-y-1.5">
        <Label>Email</Label>
        <p className="text-sm">{email}</p>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="fullName">Display name</Label>
        <div className="flex gap-2">
          <Input id="fullName" value={fullName} onChange={(e) => setFullName(e.target.value)} />
          <Button variant="outline" disabled={pending} onClick={() => run(() => updateProfileAction(fullName), "Profile saved")}>
            Save
          </Button>
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="pw">New password</Label>
        <div className="flex gap-2">
          <Input id="pw" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} />
          <Button
            variant="outline"
            disabled={pending || pw.length === 0}
            onClick={() => run(() => changePasswordAction(pw), "Password changed", () => setPw(""))}
          >
            Change
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">At least 10 characters with a letter and a number.</p>
      </div>
    </div>
  );
}

export function SmtpTest({ configured }: { configured: boolean }) {
  const { pending, run } = useAction();
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-sm">
        SMTP is{" "}
        {configured ? <Badge variant="success">configured</Badge> : <Badge variant="danger">not configured</Badge>}
        <span className="block text-xs text-muted-foreground">Used to send customer portal verification codes.</span>
      </p>
      <Button variant="outline" disabled={pending || !configured} onClick={() => run(sendTestEmailAction, "Test email sent to your address")}>
        {pending ? <Loader2 className="animate-spin" /> : <Mail />} Send test email
      </Button>
    </div>
  );
}
