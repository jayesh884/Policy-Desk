import { ImportTypePage } from "@/components/imports/import-type-page";

export const metadata = { title: "Import Master Excel" };

export default function ExcelImportPage() {
  return (
    <ImportTypePage
      type="EXCEL_MASTER"
      title="Import Master Excel"
      description="Your Excel Master Report is the baseline for customers and policies."
      accept=".xlsx,.xls,.csv"
      uploadTitle="Upload Excel Master Report"
      uploadDescription="Columns: Policy No., Name, F.U.P., Sum Ass., Plan/T/PT, D.O.C., Mode, Premium, Mobile No., Agency Code, Address, DOB"
      rules={[
        "The header row is found automatically; Policy No., Name and Agency Code are required.",
        "Policy numbers and agency codes are kept as text. “LIC0247287J” and “0247287J” are treated as the same code.",
        "Dates are read as dd/mm/yyyy (or Excel dates). F.U.P. is stored as a month.",
        "Policies are matched by Agency Code + Policy No. — never by name.",
        "Policies with the same name and date of birth are grouped under one customer.",
        "Existing values are never cleared by empty cells, and an older F.U.P. never replaces a newer one.",
        "You review new policies, changes and conflicts before anything is saved.",
      ]}
    />
  );
}
