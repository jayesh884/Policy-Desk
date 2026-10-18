import "server-only";
import { jsPDF } from "jspdf";
import { autoTable } from "jspdf-autotable";
import { AGENT, formatPhone } from "@/lib/agent-profile";
import { currentMonthIso, formatDate, formatMonth } from "@/lib/utils/format";
import { dueDateFromFup } from "@/lib/utils/normalize";
import type { ShareCustomer, SharePolicy } from "./share-text";
import { PDF_ILLUSTRATION } from "@/lib/assets/pdf-illustration";
import { planName } from "@/lib/lic-plans";
import { MANUAL_STATUSES, policyStatus, statusText, todayIst, type PolicyStatusCode } from "@/lib/utils/policy-status";

/*
 * Branded PDF documents. Built-in PDF fonts have no ₹ glyph, so amounts use "Rs.".
 */

type RGB = [number, number, number];
const NAVY: RGB = [30, 27, 75];
const INDIGO: RGB = [79, 70, 229];
const SKY: RGB = [14, 165, 233];
const INK: RGB = [15, 23, 42];
const SLATE: RGB = [100, 116, 139];
const LINE: RGB = [226, 232, 240];
const PANEL: RGB = [248, 250, 252];

const nf = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 });
export function rs(v: number | string | null | undefined): string {
  if (v === null || v === undefined || v === "") return "-";
  const n = Number(v);
  return Number.isFinite(n) ? `Rs. ${nf.format(n)}` : "-";
}
const d = (v: string | null | undefined) => (v ? formatDate(v) : "-");
const PER_YEAR: Record<string, number> = { Monthly: 12, SSS: 12, Quarterly: 4, "Half-Yearly": 2, Yearly: 1 };
const generatedAt = () =>
  new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

type Status = { label: string; text: RGB };
const STATUS_RGB: Record<PolicyStatusCode, RGB> = {
  INFORCE: [21, 128, 61],
  GRACE: [180, 83, 9],
  LAPSED: [190, 18, 60],
  PAID_UP: [194, 65, 12],
  CLOSED: [71, 85, 105],
  FULLY_PAID: [15, 118, 110],
  MATURED: [109, 40, 217],
  UNKNOWN: SLATE,
  SURRENDERED: [185, 28, 28],
  FP_CHEQUE_DISHONOUR: [185, 28, 28],
  DEATH_CLAIM: [185, 28, 28],
  MARKED_CLOSED: [185, 28, 28],
};
/** LIC-rule status (In force / Grace / Lapsed / Paid-up / Fully paid / Matured). */
function statusOf(p: SharePolicy): Status {
  const s = policyStatus(p);
  return { label: statusText(s).label.toUpperCase(), text: STATUS_RGB[s.code] };
}
const planText = (p: SharePolicy) => {
  const name = planName(p);
  return `${p.plan_term_premium_term ?? "-"}${name ? ` (${name})` : ""}`;
};
function fupText(p: SharePolicy) {
  if (p.manual_status) return MANUAL_STATUSES[p.manual_status]?.label ?? "Marked";
  if (p.maturity_date && p.maturity_date <= todayIst()) return "Matured";
  return p.policy_status === "No premium due" && !p.first_unpaid_premium ? "No premium due" : p.first_unpaid_premium ? formatMonth(p.first_unpaid_premium) : "-";
}

/* ───────────────────────────── Letterhead & footer ───────────────────────────── */
/** Agent letterhead. `light`: pale indigo band with dark text (for list exports that get printed). */
function letterhead(doc: jsPDF, compact = false, light = false): number {
  const w = doc.internal.pageSize.getWidth();
  const h = compact ? 24 : 34;
  doc.setFillColor(...(light ? ([238, 242, 255] as RGB) : NAVY));
  doc.rect(0, 0, w, h, "F");
  // Accent stripe
  doc.setFillColor(...INDIGO);
  doc.rect(0, h, w * 0.62, 1.4, "F");
  doc.setFillColor(...SKY);
  doc.rect(w * 0.62, h, w * 0.38, 1.4, "F");

  // Monogram
  const m = compact ? 12 : 16;
  const mx = 14;
  const my = (h - m) / 2;
  doc.setFillColor(...INDIGO);
  doc.roundedRect(mx, my, m, m, 3, 3, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(compact ? 9 : 11);
  doc.setTextColor(255, 255, 255);
  const initials = AGENT.name.split(" ").map((p) => p[0]).join("").slice(0, 2);
  doc.text(initials, mx + m / 2, my + m / 2 + (compact ? 1.2 : 1.5), { align: "center" });

  const tx = mx + m + 5;
  doc.setFontSize(compact ? 12.5 : 16);
  if (light) doc.setTextColor(...NAVY);
  doc.text(AGENT.name, tx, compact ? 11 : 15);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(compact ? 8 : 9.5);
  if (light) doc.setTextColor(...INDIGO);
  else doc.setTextColor(199, 210, 254);
  doc.text(`${AGENT.designation}  ·  Life · Health · General Insurance`, tx, compact ? 16.5 : 21.5);

  // Contact block (right)
  doc.setFontSize(compact ? 8 : 9);
  if (light) doc.setTextColor(...SLATE);
  else doc.setTextColor(226, 232, 240);
  const right = w - 14;
  const phones = AGENT.phones.map(formatPhone).join("   |   ");
  doc.text(`Phone: ${phones}`, right, compact ? 10.5 : 13.5, { align: "right" });
  doc.text(`Email: ${AGENT.email}`, right, compact ? 15.5 : 19, { align: "right" });
  if (!compact) doc.text(AGENT.city, right, 24.5, { align: "right" });
  return h + 1.4;
}

function footer(doc: jsPDF, repeatLetterhead = false) {
  const pages = doc.getNumberOfPages();
  const w = doc.internal.pageSize.getWidth();
  const h = doc.internal.pageSize.getHeight();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    if (repeatLetterhead && i > 1) letterhead(doc, true);
    doc.setDrawColor(...LINE);
    doc.setLineWidth(0.3);
    doc.line(14, h - 17, w - 14, h - 17);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.setTextColor(...INK);
    doc.text(`${AGENT.name}, ${AGENT.designation}`, 14, h - 12.5);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...SLATE);
    doc.text(`${AGENT.phones.map(formatPhone).join(" / ")}  ·  ${AGENT.email}`, 14, h - 8.5);
    doc.text(`Page ${i} of ${pages}`, w - 14, h - 12.5, { align: "right" });
    doc.setFontSize(6.8);
    doc.setTextColor(148, 163, 184);
    doc.text("Compiled from LIC / insurer documents for information. Not an official insurer document.", w / 2, h - 4, { align: "center" });
  }
}

function sectionTitle(doc: jsPDF, text: string, y: number) {
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10.5);
  doc.setTextColor(...INK);
  doc.text(text.toUpperCase(), 14, y);
  doc.setDrawColor(...INDIGO);
  doc.setLineWidth(0.8);
  doc.line(14, y + 1.8, 24, y + 1.8);
}

/* ───────────────────────────── Customer statement ───────────────────────────── */
export function customerPdf(c: ShareCustomer, policies: SharePolicy[]): Uint8Array {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const w = doc.internal.pageSize.getWidth();
  let y = letterhead(doc) + 11;

  // Title block with the portal illustration on the right
  const imgW = 46;
  const imgH = (imgW * PDF_ILLUSTRATION.height) / PDF_ILLUSTRATION.width;
  const titleTop = y;
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(...LINE);
  doc.roundedRect(w - 14 - imgW - 2, titleTop - 6, imgW + 2, imgH + 2, 3, 3, "FD");
  doc.addImage(PDF_ILLUSTRATION.dataUrl, "JPEG", w - 14 - imgW - 1, titleTop - 5, imgW, imgH);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(...INDIGO);
  doc.text("POLICY STATEMENT", 14, y);
  y += 7;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(19);
  doc.setTextColor(...INK);
  const nameLines = doc.splitTextToSize(c.full_name, w - 28 - imgW - 8).slice(0, 2);
  doc.text(nameLines, 14, y);
  y += (nameLines.length - 1) * 7.5 + 6;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(...SLATE);
  doc.text(`Generated ${generatedAt()}`, 14, y);
  y = Math.max(y + 5, titleTop - 6 + imgH + 2 + 5);

  // Customer panel
  const panelH = 24;
  doc.setFillColor(...PANEL);
  doc.setDrawColor(...LINE);
  doc.roundedRect(14, y, w - 28, panelH, 2.5, 2.5, "FD");
  const col = (w - 28) / 3;
  const kv = (label: string, value: string, x: number, yy: number, maxW: number) => {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(...SLATE);
    doc.text(label.toUpperCase(), x, yy);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.5);
    doc.setTextColor(...INK);
    doc.text(doc.splitTextToSize(value, maxW).slice(0, 2), x, yy + 4.6);
  };
  kv("Date of birth", d(c.date_of_birth), 19, y + 7, col - 8);
  kv("Mobile", c.mobile_number ?? "-", 19 + col, y + 7, col - 8);
  kv("Email", c.email ?? "-", 19 + col * 2, y + 7, col - 10);
  kv("Address", c.address ?? "-", 19, y + 17.5, w - 46);
  y += panelH + 7;

  // Summary strip
  const totalSA = policies.reduce((a, p) => a + Number(p.sum_assured ?? 0), 0);
  const yearly = policies.reduce((a, p) => a + Number(p.premium_amount ?? 0) * (PER_YEAR[p.payment_mode ?? ""] ?? 0), 0);
  const nextDue = policies
    .filter((p) => p.first_unpaid_premium && p.first_unpaid_premium >= currentMonthIso())
    .map((p) => dueDateFromFup(p.first_unpaid_premium, p.date_of_commencement)!)
    .sort()[0];
  const tiles = [
    ["Policies", String(policies.length)],
    ["Total sum assured", rs(totalSA)],
    ["Yearly premium", yearly ? rs(yearly) : "-"],
    ["Next due date", nextDue ? d(nextDue) : "-"],
  ];
  const tw = (w - 28 - 3 * 4) / 4;
  tiles.forEach(([label, value], i) => {
    const x = 14 + i * (tw + 4);
    doc.setFillColor(i === 0 ? 238 : 255, i === 0 ? 242 : 255, 255);
    doc.setDrawColor(...LINE);
    doc.roundedRect(x, y, tw, 17, 2.5, 2.5, "FD");
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(...SLATE);
    doc.text(label.toUpperCase(), x + 4, y + 6);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11.5);
    doc.setTextColor(...INK);
    doc.text(value, x + 4, y + 12.8);
  });
  y += 17 + 10;

  sectionTitle(doc, `Policies (${policies.length})`, y);
  y += 6;

  const pageH = doc.internal.pageSize.getHeight();
  policies.forEach((p) => {
    // Keep each policy card on one page.
    if (y + 52 > pageH - 24) {
      doc.addPage();
      y = 36;
    }
    const st = statusOf(p);
    const due = p.first_unpaid_premium ? dueDateFromFup(p.first_unpaid_premium, p.date_of_commencement) : null;
    autoTable(doc, {
      startY: y,
      theme: "plain",
      margin: { left: 14, right: 14, bottom: 24, top: 36 },
      tableLineColor: LINE,
      tableLineWidth: 0.25,
      styles: { font: "helvetica", fontSize: 9, cellPadding: { top: 2.4, bottom: 2.4, left: 4, right: 3 }, textColor: INK },
      head: [[{ content: `Policy No. ${p.policy_number}`, colSpan: 2 }, { content: st.label, colSpan: 2 }]],
      headStyles: { fillColor: [238, 242, 255], textColor: NAVY, fontStyle: "bold", fontSize: 10 },
      body: [
        ["Policyholder", p.policyholder_name, "Mode", p.payment_mode ?? "-"],
        ["Plan / Term / PPT", planText(p), "Premium", rs(p.premium_amount)],
        ["Date of commencement", d(p.date_of_commencement), "Sum assured", rs(p.sum_assured)],
        ["F.U.P.", fupText(p), "Next due date", due && !p.manual_status && fupText(p) !== "Matured" ? d(due) : "-"],
        ["Maturity date", d(p.maturity_date), "", ""],
        ...(p.nominee_name ? [["Nominee", `${p.nominee_name}${p.nominee_relation ? ` (${p.nominee_relation})` : ""}`, "", ""]] : []),
      ],
      columnStyles: {
        0: { textColor: SLATE, cellWidth: 46 },
        1: { fontStyle: "bold" },
        2: { textColor: SLATE, cellWidth: 30 },
        3: { fontStyle: "bold", halign: "left" },
      },
      didParseCell: (data) => {
        if (data.section === "head" && data.column.index === 2) {
          data.cell.styles.halign = "right";
          data.cell.styles.textColor = st.text;
          data.cell.styles.fontSize = 8;
        }
        if (data.section === "body") data.cell.styles.lineColor = LINE;
      },
      didDrawCell: (data) => {
        if (data.section === "body" && data.row.index > 0 && data.column.index === 0) {
          doc.setDrawColor(...LINE);
          doc.setLineWidth(0.15);
          doc.line(data.cell.x, data.cell.y, data.cell.x + (w - 28), data.cell.y);
        }
      },
    });
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 6;
  });

  footer(doc, true);
  return new Uint8Array(doc.output("arraybuffer"));
}

/* ───────────────────────────── Policy list ───────────────────────────── */
export interface ExportPolicyRow extends SharePolicy {
  agency_code: string;
  mobile: string | null;
}

export function policiesPdf(rows: ExportPolicyRow[], title: string, filterText: string): Uint8Array {
  const doc = new jsPDF({ unit: "mm", format: "a4", orientation: "landscape" });
  const w = doc.internal.pageSize.getWidth();
  let y = letterhead(doc, true, true) + 9;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(15);
  doc.setTextColor(...INK);
  doc.text(title, 14, y);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(...SLATE);
  doc.text(`Generated ${generatedAt()}`, w - 14, y, { align: "right" });
  y += 5.5;
  const totalPrem = rows.reduce((a, p) => a + Number(p.premium_amount ?? 0), 0);
  const totalSA = rows.reduce((a, p) => a + Number(p.sum_assured ?? 0), 0);
  doc.text(`${filterText}  ·  ${rows.length} ${rows.length === 1 ? "policy" : "policies"}  ·  Sum assured ${rs(totalSA)}  ·  Installment premium ${rs(totalPrem)}`, 14, y);
  y += 5;

  autoTable(doc, {
    startY: y,
    theme: "striped",
    margin: { left: 14, right: 14, bottom: 24, top: 32 },
    styles: { font: "helvetica", fontSize: 8, cellPadding: 2, textColor: INK, lineColor: LINE, lineWidth: 0.1 },
    headStyles: { fillColor: [224, 231, 255], textColor: NAVY, fontStyle: "bold", fontSize: 8, lineColor: [199, 210, 254], lineWidth: 0.1 },
    alternateRowStyles: { fillColor: PANEL },
    head: [["#", "Policy No.", "Policyholder", "Mobile", "Plan/T/PT", "D.O.C.", "Mode", "Premium", "Sum assured", "F.U.P.", "Next due", "Status", "Maturity", "Agency"]],
    body: rows.map((p, i) => [
      String(i + 1),
      p.policy_number,
      p.policyholder_name,
      p.mobile ?? "-",
      planText(p),
      d(p.date_of_commencement),
      p.payment_mode ?? "-",
      rs(p.premium_amount),
      rs(p.sum_assured),
      fupText(p),
      p.first_unpaid_premium && !p.manual_status && fupText(p) !== "Matured" ? d(dueDateFromFup(p.first_unpaid_premium, p.date_of_commencement)) : "-",
      statusText(policyStatus(p)).label,
      d(p.maturity_date),
      p.agency_code,
    ]),
    rowPageBreak: "avoid",
    columnStyles: { 0: { halign: "right", cellWidth: 11, textColor: SLATE }, 1: { fontStyle: "bold" }, 7: { halign: "right" }, 8: { halign: "right" } },
    didParseCell: (data) => {
      if (data.section !== "body") return;
      // Surrendered / FP cheque dishonour / death claim / closed: light red row.
      if (rows[data.row.index].manual_status) data.cell.styles.fillColor = [254, 226, 226];
      if (data.column.index === 9 || data.column.index === 11) {
        data.cell.styles.textColor = statusOf(rows[data.row.index]).text;
        data.cell.styles.fontStyle = "bold";
      }
    },
    // Repeat the compact letterhead on continuation pages.
    willDrawPage: (data) => {
      if (data.pageNumber > 1) letterhead(doc, true, true);
    },
  });
  footer(doc);
  return new Uint8Array(doc.output("arraybuffer"));
}
