"use client";
import { isQueued, runOrQueue, toastQueued } from "@/lib/offline/outbox";

import { useSafeTransition } from "@/lib/hooks/use-safe-transition";
import { useState } from "react";
import { Loader2, Save } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/primitives";
import { DatePicker } from "@/components/ui/date-picker";


export interface AgentDetails {
  agent_name: string;
  agent_code: string;
  branch: string;
  licence_no: string;
  licence_expiry: string;
  mobile: string;
}

/** Saved once; printed on every lead PDF. */
export function AgentDetailsForm({ initial }: { initial: AgentDetails }) {
  const [v, setV] = useState(initial);
  const [pending, start] = useSafeTransition();
  const set = (k: keyof AgentDetails) => (e: React.ChangeEvent<HTMLInputElement>) => setV((s) => ({ ...s, [k]: e.target.value }));
  const save = () =>
    start(async () => {
      const res = await runOrQueue("saveAgentSettings", "Agent details", v);
      if (isQueued(res)) return toastQueued();
      if (res.ok) toast.success("Agent details saved");
      else toast.error(res.error);
    });
  return (
    <form
      className="grid gap-4 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <div className="space-y-1.5">
        <Label htmlFor="ag-name">Agent name</Label>
        <Input id="ag-name" value={v.agent_name} onChange={set("agent_name")} className="h-11" />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="ag-code">Agent code</Label>
        <Input id="ag-code" value={v.agent_code} onChange={set("agent_code")} className="h-11 uppercase" />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="ag-mobile">Mobile</Label>
        <Input id="ag-mobile" inputMode="tel" maxLength={10} value={v.mobile} onChange={(e) => setV((s) => ({ ...s, mobile: e.target.value.replace(/\D/g, "") }))} className="h-11" />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="ag-branch">Branch</Label>
        <Input id="ag-branch" value={v.branch} onChange={set("branch")} className="h-11" />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="ag-lic">Licence number</Label>
        <Input id="ag-lic" value={v.licence_no} onChange={set("licence_no")} className="h-11 uppercase" />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="ag-exp">Licence expiry</Label>
        <DatePicker id="ag-exp" value={v.licence_expiry} onChange={(iso) => setV((s) => ({ ...s, licence_expiry: iso }))} inputClassName="h-11" />
      </div>
      <div className="sm:col-span-2">
        <Button type="submit" disabled={pending} className="h-11">
          {pending ? <Loader2 className="animate-spin" /> : <Save />} Save agent details
        </Button>
      </div>
    </form>
  );
}
