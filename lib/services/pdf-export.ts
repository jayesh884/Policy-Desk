import "server-only";
import { jsPDF } from "jspdf";
import { autoTable } from "jspdf-autotable";
import { AGENT, formatPhone } from "@/lib/agent-profile";
import { currentMonthIso, formatDate, formatMonth } from "@/lib/utils/format";
import { dueDateFromFup } from "@/lib/utils/normalize";
import type { ShareCustomer, SharePolicy } from "./share-text";
import { PDF_ILLUSTRATION } from "@/lib/assets/pdf-illustration";
import { planName } from "@/lib/lic-plans";
import { MANUAL_STATUSES, hasPremiumDue, policyStatus, statusText, todayIst, type PolicyStatusCode } from "@/lib/utils/policy-status";
import { pdfLocale, type PdfLocale } from "@/lib/i18n/pdf";
import { PdfWriter } from "./pdf-script";

/*
 * Branded PDF documents in English, Hindi or Gujarati (labels only; names and numbers stay as
 * stored). Hindi/Gujarati text is drawn by PdfWriter (lib/services/pdf-script.ts).
 * Built-in PDF fonts have no ₹ glyph, so amounts use "Rs.".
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
const finalY = (doc: jsPDF) => (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;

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
/** LIC-rule or marked status, in the document language. */
function statusOf(p: SharePolicy, L: PdfLocale): Status {
  const s = policyStatus(p);
  const label = L.status(s.code, statusText(s).label);
  return { label: L.lang === "en" ? label.toUpperCase() : label, text: STATUS_RGB[s.code] };
}
const planText = (p: SharePolicy) => {
  const name = planName(p);
  return `${p.plan_term_premium_term ?? "-"}${name ? ` (${name})` : ""}`;
};
function fupText(p: SharePolicy, L: PdfLocale) {
  if (p.manual_status) return L.status(policyStatus(p).code, MANUAL_STATUSES[p.manual_status]?.label ?? "Marked");
  if (p.maturity_date && p.maturity_date <= todayIst()) return L.t.matured;
  return p.policy_status === "No premium due" && !p.first_unpaid_premium ? L.t.noPremiumDue : p.first_unpaid_premium ? formatMonth(p.first_unpaid_premium) : "-";
}
/** Label/value pairs for the maturity / bonus / surrender / loan values picked for the PDF. */
function valuePairs(p: SharePolicy, L: PdfLocale): [string, string][] {
  const v = p.values;
  if (!v) return [];
  const T = L.t;
  const withDate = (amount: number, asOn: string | null) => (asOn ? `${rs(amount)} (${T.asOn(d(asOn))})` : rs(amount));
  const out: [string, string][] = [];
  if (v.MATURITY) out.push([T.maturityAmount, withDate(v.MATURITY.amount, v.MATURITY.as_on)]);
  if (v.BONUS) out.push([T.bonus, withDate(v.BONUS.amount, v.BONUS.as_on)]);
  if (v.SURRENDER) out.push([T.surrenderValue, withDate(v.SURRENDER.amount, v.SURRENDER.as_on)]);
  if (v.LOAN) {
    out.push([T.loanAmount, rs(v.LOAN.amount)], [T.loanDate, d(v.LOAN.loan_date)]);
    out.push([`${T.loanInterest} (${T.asOn(d(v.LOAN.as_on))})`, rs(v.LOAN.interest_amount ?? 0)]);
  }
  return out;
}

/** Pairs → 4-cell table rows (label, value, label, value). */
function pairRows(pairs: [string, string][]): string[][] {
  const rows: string[][] = [];
  for (let i = 0; i < pairs.length; i += 2) rows.push([...pairs[i], ...(pairs[i + 1] ?? ["", ""])]);
  return rows;
}

/** Marked (surrender / death claim / closed …) or matured: no next premium. */
const noNextDue = (p: SharePolicy) => !hasPremiumDue(p);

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

function footer(doc: jsPDF, pw: PdfWriter, L: PdfLocale, repeatLetterhead = false) {
  const pages = doc.getNumberOfPages();
  const w = doc.internal.pageSize.getWidth();
  const h = doc.internal.pageSize.getHeight();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    if (repeatLetterhead && i > 1) letterhead(doc, true);
    doc.setDrawColor(...LINE);
    doc.setLineWidth(0.3);
    doc.line(14, h - 17, w - 14, h - 17);
    pw.text(`${AGENT.name}, ${AGENT.designation}`, 14, h - 12.5, { size: 8, bold: true, color: INK });
    pw.text(`${AGENT.phones.map(formatPhone).join(" / ")}  ·  ${AGENT.email}`, 14, h - 8.5, { size: 8, color: SLATE });
    pw.text(L.t.page(i, pages), w - 14, h - 12.5, { size: 8, color: SLATE, align: "right" });
    pw.text(L.t.disclaimer, w / 2, h - 4, { size: 6.8, color: [148, 163, 184], align: "center" });
  }
}

const caps = (L: PdfLocale, s: string) => (L.lang === "en" ? s.toUpperCase() : s);

function sectionTitle(doc: jsPDF, pw: PdfWriter, L: PdfLocale, text: string, y: number) {
  pw.text(caps(L, text), 14, y, { size: 10.5, bold: true, color: INK });
  doc.setDrawColor(...INDIGO);
  doc.setLineWidth(0.8);
  doc.line(14, y + 1.8, 24, y + 1.8);
}

/** Small label + bold value (two lines max). */
function keyValue(pw: PdfWriter, L: PdfLocale, label: string, value: string, x: number, y: number, maxW: number) {
  pw.text(caps(L, label), x, y, { size: 7.5, color: SLATE });
  pw.lines(pw.wrap(value, maxW, 9.5, true).slice(0, 2), x, y + 4.6, { size: 9.5, bold: true, color: INK, lineHeight: 4.2 });
}

/** Summary tiles in one row. Returns the y below them. */
function tiles(doc: jsPDF, pw: PdfWriter, L: PdfLocale, items: [string, string][], y: number): number {
  const w = doc.internal.pageSize.getWidth();
  const tw = (w - 28 - (items.length - 1) * 4) / items.length;
  items.forEach(([label, value], i) => {
    const x = 14 + i * (tw + 4);
    doc.setFillColor(i === 0 ? 238 : 255, i === 0 ? 242 : 255, 255);
    doc.setDrawColor(...LINE);
    doc.roundedRect(x, y, tw, 17, 2.5, 2.5, "FD");
    pw.text(caps(L, label), x + 4, y + 6, { size: 7.5, color: SLATE });
    pw.text(value, x + 4, y + 12.8, { size: 11.5, bold: true, color: INK });
  });
  return y + 17;
}

function totals(policies: SharePolicy[]) {
  const totalSA = policies.reduce((a, p) => a + Number(p.sum_assured ?? 0), 0);
  const live = policies.filter((p) => !noNextDue(p));
  const yearly = live.reduce((a, p) => a + Number(p.premium_amount ?? 0) * (PER_YEAR[p.payment_mode ?? ""] ?? 0), 0);
  const nextDue = live
    .filter((p) => p.first_unpaid_premium && p.first_unpaid_premium >= currentMonthIso())
    .map((p) => dueDateFromFup(p.first_unpaid_premium, p.date_of_commencement)!)
    .sort()[0];
  return { totalSA, yearly, nextDue };
}

/** Title block with the portal illustration on the right. Returns the next y. */
function titleBlock(doc: jsPDF, pw: PdfWriter, L: PdfLocale, kicker: string, name: string, y: number): number {
  const w = doc.internal.pageSize.getWidth();
  const imgW = 46;
  const imgH = (imgW * PDF_ILLUSTRATION.height) / PDF_ILLUSTRATION.width;
  const titleTop = y;
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(...LINE);
  doc.roundedRect(w - 14 - imgW - 2, titleTop - 6, imgW + 2, imgH + 2, 3, 3, "FD");
  doc.addImage(PDF_ILLUSTRATION.dataUrl, "JPEG", w - 14 - imgW - 1, titleTop - 5, imgW, imgH);

  pw.text(kicker, 14, y, { size: 9, color: INDIGO });
  y += 7;
  const nameLines = pw.wrap(name, w - 28 - imgW - 8, 19, true).slice(0, 2);
  pw.lines(nameLines, 14, y, { size: 19, bold: true, color: INK, lineHeight: 7.5 });
  y += (nameLines.length - 1) * 7.5 + 6;
  pw.text(L.t.generated(generatedAt()), 14, y, { size: 8.5, color: SLATE });
  return Math.max(y + 5, titleTop - 6 + imgH + 2 + 5);
}

/** Customer contact panel. Returns the next y. */
function customerPanel(doc: jsPDF, pw: PdfWriter, L: PdfLocale, c: ShareCustomer, y: number): number {
  const w = doc.internal.pageSize.getWidth();
  const panelH = 24;
  doc.setFillColor(...PANEL);
  doc.setDrawColor(...LINE);
  doc.roundedRect(14, y, w - 28, panelH, 2.5, 2.5, "FD");
  const col = (w - 28) / 3;
  keyValue(pw, L, L.t.dob, d(c.date_of_birth), 19, y + 7, col - 8);
  keyValue(pw, L, L.t.mobile, c.mobile_number ?? "-", 19 + col, y + 7, col - 8);
  keyValue(pw, L, L.t.email, c.email ?? "-", 19 + col * 2, y + 7, col - 10);
  keyValue(pw, L, L.t.address, c.address ?? "-", 19, y + 17.5, w - 46);
  return y + panelH + 7;
}

/** One bordered card per policy, each kept on one page. Returns the next y. */
function policyCards(doc: jsPDF, pw: PdfWriter, L: PdfLocale, policies: SharePolicy[], startY: number): number {
  const w = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const T = L.t;
  let y = startY;
  policies.forEach((p) => {
    const extra = valuePairs(p, L);
    if (y + 52 + Math.ceil(extra.length / 2) * 7 > pageH - 24) {
      doc.addPage();
      y = 36;
    }
    const st = statusOf(p, L);
    const due = p.first_unpaid_premium && !noNextDue(p) ? dueDateFromFup(p.first_unpaid_premium, p.date_of_commencement) : null;
    autoTable(doc, {
      startY: y,
      theme: "plain",
      margin: { left: 14, right: 14, bottom: 24, top: 36 },
      tableLineColor: LINE,
      tableLineWidth: 0.25,
      styles: { font: "helvetica", fontSize: 9, cellPadding: { top: 2.4, bottom: 2.4, left: 4, right: 3 }, textColor: INK, valign: "middle" },
      head: [[{ content: T.policyNo(p.policy_number), colSpan: 2 }, { content: st.label, colSpan: 2 }]],
      headStyles: { fillColor: [238, 242, 255], textColor: NAVY, fontStyle: "bold", fontSize: 10 },
      body: [
        [T.policyholder, p.policyholder_name, T.mode, L.mode(p.payment_mode)],
        [T.planTermPpt, planText(p), T.premium, rs(p.premium_amount)],
        [T.doc, d(p.date_of_commencement), T.sumAssured, rs(p.sum_assured)],
        [T.fup, fupText(p, L), T.nextDueDate, due ? d(due) : "-"],
        ...pairRows([[T.maturityDate, d(p.maturity_date)], ...extra]),
        ...(p.nominee_name ? [[T.nominee, `${p.nominee_name}${p.nominee_relation ? ` (${p.nominee_relation})` : ""}`, "", ""]] : []),
      ],
      columnStyles: {
        0: { textColor: SLATE, cellWidth: 46 },
        1: { fontStyle: "bold" },
        2: { textColor: SLATE, cellWidth: 38 },
        3: { fontStyle: "bold", halign: "left" },
      },
      ...pw.tableHooks({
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
      }),
    });
    y = finalY(doc) + 6;
  });
  return y;
}

/* ───────────────────────────── Customer statement ───────────────────────────── */
export function customerPdf(c: ShareCustomer, policies: SharePolicy[], lang?: string | null): Uint8Array {
  const L = pdfLocale(lang);
  const doc = new jsPDF({ unit: "mm", format: "a4", compress: true, floatPrecision: 3 });
  const pw = new PdfWriter(doc);
  let y = letterhead(doc) + 11;
  y = titleBlock(doc, pw, L, L.t.statement, c.full_name, y);
  y = customerPanel(doc, pw, L, c, y);

  const s = totals(policies);
  y =
    tiles(
      doc,
      pw,
      L,
      [
        [L.t.policies, String(policies.length)],
        [L.t.totalSA, rs(s.totalSA)],
        [L.t.yearlyPremium, s.yearly ? rs(s.yearly) : "-"],
        [L.t.nextDueDate, s.nextDue ? d(s.nextDue) : "-"],
      ],
      y,
    ) + 10;

  sectionTitle(doc, pw, L, L.t.policiesN(policies.length), y);
  policyCards(doc, pw, L, policies, y + 6);
  footer(doc, pw, L, true);
  return new Uint8Array(doc.output("arraybuffer"));
}

/* ───────────────────────────── Family statement ───────────────────────────── */
export interface FamilyMemberPdf extends ShareCustomer {
  is_head: boolean;
  policies: SharePolicy[];
}

/** Every family member's policies in one document: head first, then members A–Z. */
export function familyPdf(members: FamilyMemberPdf[], lang?: string | null): Uint8Array {
  const L = pdfLocale(lang);
  const T = L.t;
  const doc = new jsPDF({ unit: "mm", format: "a4", compress: true, floatPrecision: 3 });
  const pw = new PdfWriter(doc);
  const w = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const ordered = [...members].sort((a, b) => Number(b.is_head) - Number(a.is_head) || a.full_name.localeCompare(b.full_name));
  const head = ordered[0];
  const all = ordered.flatMap((m) => m.policies);

  let y = letterhead(doc) + 11;
  y = titleBlock(doc, pw, L, T.familyStatement, head?.full_name ?? "-", y);
  if (head) y = customerPanel(doc, pw, L, head, y);

  const s = totals(all);
  y =
    tiles(
      doc,
      pw,
      L,
      [
        [T.members, String(ordered.length)],
        [T.policies, String(all.length)],
        [T.totalSA, rs(s.totalSA)],
        [T.yearlyPremium, s.yearly ? rs(s.yearly) : "-"],
      ],
      y,
    ) + 9;

  sectionTitle(doc, pw, L, T.members, y);
  autoTable(doc, {
    startY: y + 5,
    theme: "striped",
    margin: { left: 14, right: 14, bottom: 24, top: 36 },
    styles: { font: "helvetica", fontSize: 8.5, cellPadding: 2.2, textColor: INK, lineColor: LINE, lineWidth: 0.1, valign: "middle" },
    headStyles: { fillColor: [224, 231, 255], textColor: NAVY, fontStyle: "bold" },
    alternateRowStyles: { fillColor: PANEL },
    head: [[T.member, T.dob, T.mobile, T.policies, T.yearlyPremium, T.nextDueDate]],
    body: ordered.map((m) => {
      const ms = totals(m.policies);
      return [
        m.is_head ? `${m.full_name} (${T.familyHead})` : m.full_name,
        d(m.date_of_birth),
        m.mobile_number ?? "-",
        String(m.policies.length),
        ms.yearly ? rs(ms.yearly) : "-",
        ms.nextDue ? d(ms.nextDue) : "-",
      ];
    }),
    columnStyles: { 0: { fontStyle: "bold", cellWidth: 64 }, 3: { halign: "right" }, 4: { halign: "right" } },
    ...pw.tableHooks(),
  });
  y = finalY(doc) + 11;

  // Each member's policy cards, under a member band.
  for (const m of ordered) {
    if (!m.policies.length) continue;
    if (y + 62 > pageH - 24) {
      doc.addPage();
      y = 38;
    }
    doc.setFillColor(...(m.is_head ? ([224, 231, 255] as RGB) : ([241, 245, 249] as RGB)));
    doc.roundedRect(14, y - 5.5, w - 28, 9, 2, 2, "F");
    pw.text(`${T.memberPolicies(m.full_name, m.policies.length)}${m.is_head ? `  ·  ${T.familyHead}` : ""}`, 18, y + 0.6, { size: 10, bold: true, color: NAVY });
    y = policyCards(doc, pw, L, m.policies, y + 7) + 3;
  }

  footer(doc, pw, L, true);
  return new Uint8Array(doc.output("arraybuffer"));
}

/* ───────────────────────────── Policy list ───────────────────────────── */
export interface ExportPolicyRow extends SharePolicy {
  agency_code: string;
  mobile: string | null;
}

export function policiesPdf(rows: ExportPolicyRow[], kind: "master" | "selected", filterText: string, lang?: string | null): Uint8Array {
  const L = pdfLocale(lang);
  const C = L.t.col;
  const doc = new jsPDF({ unit: "mm", format: "a4", orientation: "landscape", compress: true, floatPrecision: 3 });
  const pw = new PdfWriter(doc);
  const w = doc.internal.pageSize.getWidth();
  let y = letterhead(doc, true, true) + 9;

  pw.text(L.t.listTitle[kind], 14, y, { size: 15, bold: true, color: INK });
  pw.text(L.t.generated(generatedAt()), w - 14, y, { size: 9, color: SLATE, align: "right" });
  y += 5.5;
  const totalPrem = rows.reduce((a, p) => a + Number(p.premium_amount ?? 0), 0);
  const totalSA = rows.reduce((a, p) => a + Number(p.sum_assured ?? 0), 0);
  pw.text(L.t.listSummary(kind === "selected" ? L.t.ticked : filterText, rows.length, rs(totalSA), rs(totalPrem)), 14, y, { size: 9, color: SLATE });
  y += 5;

  autoTable(doc, {
    startY: y,
    theme: "striped",
    margin: { left: 14, right: 14, bottom: 24, top: 32 },
    styles: { font: "helvetica", fontSize: 8, cellPadding: 2, textColor: INK, lineColor: LINE, lineWidth: 0.1 },
    headStyles: { fillColor: [224, 231, 255], textColor: NAVY, fontStyle: "bold", fontSize: 8, lineColor: [199, 210, 254], lineWidth: 0.1 },
    alternateRowStyles: { fillColor: PANEL },
    head: [[C.no, C.policyNo, C.holder, C.mobile, C.plan, C.doc, C.mode, C.premium, C.sa, C.fup, C.nextDue, C.status, C.maturity, C.agency]],
    body: rows.map((p, i) => [
      String(i + 1),
      p.policy_number,
      p.policyholder_name,
      p.mobile ?? "-",
      planText(p),
      d(p.date_of_commencement),
      L.mode(p.payment_mode),
      rs(p.premium_amount),
      rs(p.sum_assured),
      fupText(p, L),
      p.first_unpaid_premium && !noNextDue(p) ? d(dueDateFromFup(p.first_unpaid_premium, p.date_of_commencement)) : "-",
      L.status(policyStatus(p).code, statusText(policyStatus(p)).label),
      d(p.maturity_date),
      p.agency_code,
    ]),
    rowPageBreak: "avoid",
    columnStyles: { 0: { halign: "right", cellWidth: 11, textColor: SLATE }, 1: { fontStyle: "bold" }, 7: { halign: "right" }, 8: { halign: "right" } },
    ...pw.tableHooks({
      didParseCell: (data) => {
        if (data.section !== "body") return;
        // Surrendered / FP cheque dishonour / death claim / closed: light red row.
        if (rows[data.row.index].manual_status) data.cell.styles.fillColor = [254, 226, 226];
        if (data.column.index === 9 || data.column.index === 11) {
          data.cell.styles.textColor = statusOf(rows[data.row.index], L).text;
          data.cell.styles.fontStyle = "bold";
        }
      },
    }),
    // Repeat the compact letterhead on continuation pages.
    willDrawPage: (data) => {
      if (data.pageNumber > 1) letterhead(doc, true, true);
    },
  });
  footer(doc, pw, L);
  return new Uint8Array(doc.output("arraybuffer"));
}
