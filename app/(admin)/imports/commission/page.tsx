import { ImportTypePage } from "@/components/imports/import-type-page";

export const metadata = { title: "Commission Bills" };

export default function CommissionImportPage() {
  return (
    <ImportTypePage
      type="COMMISSION_BILL"
      title="Commission Bills"
      description="Agency commission bills: premium and commission per policy."
      accept=".pdf"
      multiple
      uploadTitle="Upload Commission Bill PDFs"
      uploadDescription="One or more “Agency Commission” bill PDFs (annexure-A is read on every page)."
      rules={[
        "Agent code, month and batch number (1st, 2nd …) are read from the bill.",
        "Every annexure row is stored with its DueDt, Risk Date, CBO, Adj.Date, premium and commission.",
        "The same policy can appear several times with different DueDt (arrears) — each is kept.",
        "Commission rows never change F.U.P. When DueDt suggests payment, a note is shown and the next due list confirms it.",
        "A batch that was already imported is detected and rows are never recorded twice.",
        "Rows for policies not yet in the master are still recorded and linked automatically by policy number.",
      ]}
    />
  );
}
