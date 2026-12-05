"use client";

import { useSafeTransition } from "@/lib/hooks/use-safe-transition";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Link2, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/primitives";
import { DatePicker } from "@/components/ui/date-picker";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { CustomerPicker, type PickedCustomer } from "@/components/customers/customer-picker";
import { createCustomerForPolicyAction, linkPolicyCustomerAction } from "@/app/(admin)/policies/actions";

export function LinkCustomerDialog({ policyId, holderName, linked }: { policyId: string; holderName: string; linked: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"existing" | "new">("existing");
  const [picked, setPicked] = useState<PickedCustomer | null>(null);
  const [name, setName] = useState(holderName);
  const [dob, setDob] = useState("");
  const [mobile, setMobile] = useState("");
  const [pending, start] = useSafeTransition();

  const save = () =>
    start(async () => {
      const res =
        mode === "existing"
          ? picked
            ? await linkPolicyCustomerAction(policyId, picked.id)
            : { ok: false as const, error: "Choose a customer" }
          : await createCustomerForPolicyAction(policyId, { full_name: name, date_of_birth: dob || null, mobile_number: mobile || null });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Policy linked to customer");
      setOpen(false);
      router.refresh();
    });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant={linked ? "outline" : "default"}>
          <Link2 /> {linked ? "Change customer" : "Link customer"}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Link to customer</DialogTitle>
          <DialogDescription>Customers see all policies linked to their profile in the customer portal.</DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-1 rounded-md bg-muted p-1 text-sm">
          {(["existing", "new"] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className={`rounded px-3 py-1.5 font-medium ${mode === m ? "bg-card shadow-sm" : "text-muted-foreground"}`}
            >
              {m === "existing" ? "Existing customer" : "New customer"}
            </button>
          ))}
        </div>
        {mode === "existing" ? (
          <CustomerPicker value={picked} onChange={setPicked} />
        ) : (
          <div className="grid gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="lc-name">Full name</Label>
              <Input id="lc-name" value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="lc-dob">Date of birth</Label>
                <DatePicker id="lc-dob" value={dob} onChange={setDob} startOnYears max={new Date().toISOString().slice(0, 10)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="lc-mobile">Mobile</Label>
                <Input id="lc-mobile" inputMode="numeric" value={mobile} onChange={(e) => setMobile(e.target.value)} />
              </div>
            </div>
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button onClick={save} disabled={pending}>
            {pending && <Loader2 className="animate-spin" />} Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
