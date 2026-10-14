import { ImportTypePage } from "@/components/imports/import-type-page";

export const metadata = { title: "Premium Due List" };

export default function PremiumDueImportPage() {
  return (
    <ImportTypePage
      type="PREMIUM_DUE_LIST"
      title="Premium Due List"
      description="Monthly LIC due lists are the primary source for F.U.P. updates."
      accept=".pdf"
      uploadTitle="Upload Premium Due List PDF"
      uploadDescription="The original “Premium Due List For The Agent …” PDF downloaded from LIC."
      rules={[
        "Agent code and due month are read from the PDF header; every page is processed.",
        "Each row is checked: TotPrem must equal InstPrem × Due + GST, and the row total must match the PDF grand total.",
        "Rows that cannot be read confidently are marked for manual review — nothing is guessed.",
        "F.U.P. is taken exactly as printed. It is never calculated by adding months.",
        "A later F.U.P. is proposed as an update; an earlier F.U.P. than stored is shown as a conflict for your decision.",
        "Policies not in the Policy Master appear as new-policy candidates and are only created if you approve them.",
        "Uploading the same list again changes nothing that was already applied.",
      ]}
    />
  );
}
