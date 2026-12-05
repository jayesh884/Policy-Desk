"use client";

import { useSafeTransition } from "@/lib/hooks/use-safe-transition";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRightLeft, Download, FileDown, Loader2, Share2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input, Label, NativeSelect } from "@/components/ui/primitives";
import { DatePicker } from "@/components/ui/date-picker";
import { convertLeadAction } from "@/app/(admin)/leads/actions";

/** Builds the PDF, then offers Share (WhatsApp / Email via the phone's share sheet) and Download. */
export function ExportPdfDialog({ leadId, name, open, onOpenChange }: { leadId: string; name: string; open: boolean; onOpenChange: (o: boolean) => void }) {
  const router = useRouter();
  const [mask, setMask] = useState(true);
  const [busy, setBusy] = useState(false);
  const [file, setFile] = useState<File | null>(null);

  const build = async () => {
    setBusy(true);
    try {
      const res = await fetch(`/leads/${leadId}/pdf${mask ? "?mask=1" : ""}`);
      if (!res.ok || !res.headers.get("content-type")?.includes("pdf")) throw new Error("Could not create the PDF");
      const safe = (name || "lead").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "lead";
      setFile(new File([await res.blob()], `${safe}-LIC-proposal.pdf`, { type: "application/pdf" }));
      router.refresh(); // status → Exported
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const download = () => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    const a = Object.assign(document.createElement("a"), { href: url, download: file.name });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  };
  const canShare = !!file && typeof navigator !== "undefined" && !!navigator.canShare?.({ files: [file] });
  const share = async () => {
    if (!file) return;
    try {
      await navigator.share({ files: [file], title: file.name, text: `LIC proposal details – ${name}` });
    } catch {
      /* closed the share sheet */
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) setFile(null);
        onOpenChange(o);
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Export to PDF</DialogTitle>
          <DialogDescription>Everything filled in this lead, with photos and your agent details. Empty required answers print as “NOT FILLED”.</DialogDescription>
        </DialogHeader>
        {!file ? (
          <>
            <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border border-neutral-200 px-3.5 text-sm font-medium">
              <input type="checkbox" className="h-5 w-5 accent-neutral-900" checked={mask} onChange={(e) => setMask(e.target.checked)} />
              Hide bank account number (show last 4 digits only)
            </label>
            <DialogFooter>
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button onClick={build} disabled={busy} className="h-12 md:h-10">
                {busy ? <Loader2 className="animate-spin" /> : <FileDown />} Create PDF
              </Button>
            </DialogFooter>
          </>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2">
            {canShare && (
              <Button onClick={share} className="h-12 bg-emerald-600 hover:bg-emerald-700">
                <Share2 /> Share (WhatsApp / Email)
              </Button>
            )}
            <Button variant={canShare ? "outline" : "default"} onClick={download} className="h-12">
              <Download /> Save to phone
            </Button>
            {!canShare && <p className="text-xs text-neutral-500 sm:col-span-2">Sharing straight to WhatsApp works on phones; on a computer, save the file and attach it.</p>}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

export function ExportPdfButton({ leadId, name, className, size }: { leadId: string; name: string; className?: string; size?: "sm" | "default" | "lg" }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="outline" size={size} className={className} onClick={() => setOpen(true)}>
        <FileDown /> Export PDF
      </Button>
      <ExportPdfDialog leadId={leadId} name={name} open={open} onOpenChange={setOpen} />
    </>
  );
}

/** Lead → customer + policy, once LIC has issued the policy number. */
export function ConvertDialog({
  leadId,
  agencyCodes,
  open,
  onOpenChange,
}: {
  leadId: string;
  agencyCodes: string[];
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const router = useRouter();
  const [pending, start] = useSafeTransition();
  const [policyNo, setPolicyNo] = useState("");
  const [agency, setAgency] = useState(agencyCodes[0] ?? "");
  const [doc, setDoc] = useState("");
  const [premium, setPremium] = useState("");
  const [done, setDone] = useState<{ customerId: string; policyId: string; reused: boolean } | null>(null);

  const save = () =>
    start(async () => {
      const res = await convertLeadAction(leadId, { policy_number: policyNo, agency_code: agency, date_of_commencement: doc, premium_amount: premium });
      if (!res.ok) return void toast.error(res.error, { duration: 9000 });
      setDone(res.data!);
      toast.success("Customer and policy created");
      router.refresh();
    });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Convert lead to policy</DialogTitle>
          <DialogDescription>
            Creates the customer (life assured) with this policy in your app. Plan, sum assured, mode, address, height/weight and nominee are copied from the lead. A
            customer with the same name and date of birth is reused.
          </DialogDescription>
        </DialogHeader>
        {done ? (
          <div className="space-y-3">
            <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800 ring-1 ring-emerald-200">
              Done{done.reused ? " — added to the existing customer profile" : ""}. F.U.P. will update from the next due list / commission bill.
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              <Button asChild className="h-12 md:h-10">
                <Link href={`/customers/${done.customerId}`}>Open customer</Link>
              </Button>
              <Button asChild variant="outline" className="h-12 md:h-10">
                <Link href={`/policies/${done.policyId}`}>Open policy</Link>
              </Button>
            </div>
          </div>
        ) : (
          <form
            className="grid gap-4 sm:grid-cols-2"
            onSubmit={(e) => {
              e.preventDefault();
              save();
            }}
          >
            <div className="space-y-1.5">
              <Label htmlFor="cv-pn">Policy number *</Label>
              <Input id="cv-pn" inputMode="numeric" required className="h-12 text-base md:h-10 md:text-sm" value={policyNo} onChange={(e) => setPolicyNo(e.target.value.replace(/\D/g, "").slice(0, 12))} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cv-ag">Agency code *</Label>
              <NativeSelect id="cv-ag" className="h-12 md:h-10" value={agency} onChange={(e) => setAgency(e.target.value)}>
                {agencyCodes.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </NativeSelect>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cv-doc">Date of commencement</Label>
              <DatePicker id="cv-doc" value={doc} onChange={setDoc} inputClassName="h-12 text-base md:h-10 md:text-sm" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cv-pr">Installment premium (₹)</Label>
              <Input id="cv-pr" inputMode="decimal" className="h-12 text-base md:h-10 md:text-sm" value={premium} onChange={(e) => setPremium(e.target.value.replace(/[^\d.]/g, ""))} />
            </div>
            <DialogFooter className="sm:col-span-2">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={pending || policyNo.length < 6 || !agency} className="h-12 md:h-10">
                {pending ? <Loader2 className="animate-spin" /> : <ArrowRightLeft />} Create customer & policy
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
