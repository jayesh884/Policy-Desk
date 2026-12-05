import { FileSpreadsheet } from "lucide-react";
import { ImportTypePage } from "@/components/imports/import-type-page";
import { Button } from "@/components/ui/button";

export const metadata = { title: "Import Master Excel" };

export default function ExcelImportPage() {
  return (
    <ImportTypePage
      type="EXCEL_MASTER"
      title="Import Master Excel"
      description="Your Excel Master Report is the baseline for customers and policies."
      accept=".xlsx,.xls,.csv"
      actions={
        <Button variant="outline" asChild>
          <a href="/imports/excel/template" download>
            <FileSpreadsheet /> Download Excel template
          </a>
        </Button>
      }
      uploadTitle="Upload Excel Master Report"
      uploadDescription="Columns: Policy No., Name, F.U.P., Sum Ass., Plan/T/PT, D.O.C., Mode, Premium, Mobile No., Agency Code, Address, DOB"
      rules={[
        "New here? Download the Excel template (button above), fill one policy per row and upload it here.",
        "The header row is found automatically; Policy No., Name and Agency Code are required. A row without a Policy No. is rejected.",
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
