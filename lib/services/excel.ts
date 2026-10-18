import "server-only";
import ExcelJS from "exceljs";
import { AGENT } from "@/lib/agent-profile";

/*
 * Styled Excel workbooks (light, dashboard-like): a title band on every sheet, coloured
 * header row, zebra rows, Indian number format, frozen header and filters.
 */

export type Cell = string | number | null | undefined;
export interface Column {
  header: string;
  width?: number;
  /** "money" → ₹ #,##,##0 · "int" → plain integer · "text" (default) */
  kind?: "money" | "int" | "text";
}

const INDIGO = "FF4F46E5";
const INDIGO_50 = "FFEEF2FF";
const INDIGO_100 = "FFE0E7FF";
const SLATE_500 = "FF64748B";
const SLATE_900 = "FF0F172A";
const ZEBRA = "FFF8FAFC";
const MONEY = '"₹"#,##,##0';

export const TONE = {
  indigo: { fill: "FFEEF2FF", font: "FF4338CA" },
  sky: { fill: "FFE0F2FE", font: "FF0369A1" },
  amber: { fill: "FFFEF3C7", font: "FFB45309" },
  red: { fill: "FFFEE2E2", font: "FFB91C1C" },
  emerald: { fill: "FFD1FAE5", font: "FF047857" },
  violet: { fill: "FFEDE9FE", font: "FF6D28D9" },
  slate: { fill: "FFF1F5F9", font: "FF334155" },
  yellow: { fill: "FFFEF9C3", font: "FFA16207" },
} as const;
export type Tone = keyof typeof TONE;

export function newWorkbook() {
  const wb = new ExcelJS.Workbook();
  wb.creator = AGENT.name;
  wb.created = new Date();
  return wb;
}

export const generatedAt = () =>
  new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

/** Title band (rows 1-2) across `span` columns. Returns the next free row number. */
export function titleBand(ws: ExcelJS.Worksheet, title: string, subtitle: string, span: number): number {
  ws.mergeCells(1, 1, 1, Math.max(span, 2));
  ws.mergeCells(2, 1, 2, Math.max(span, 2));
  const t = ws.getCell(1, 1);
  t.value = title;
  t.font = { bold: true, size: 15, color: { argb: SLATE_900 } };
  t.fill = { type: "pattern", pattern: "solid", fgColor: { argb: INDIGO_50 } };
  t.alignment = { vertical: "middle" };
  ws.getRow(1).height = 26;
  const s = ws.getCell(2, 1);
  s.value = `${subtitle}  ·  ${AGENT.name}  ·  Generated ${generatedAt()}`;
  s.font = { size: 9.5, color: { argb: SLATE_500 } };
  s.fill = { type: "pattern", pattern: "solid", fgColor: { argb: INDIGO_50 } };
  ws.getRow(2).height = 18;
  // Accent line under the band.
  for (let c = 1; c <= Math.max(span, 2); c++) ws.getCell(2, c).border = { bottom: { style: "medium", color: { argb: INDIGO } } };
  return 4;
}

/** A table with a styled header. `rowTone` tints whole rows (e.g. status colours). */
export function addTable(
  ws: ExcelJS.Worksheet,
  startRow: number,
  columns: Column[],
  rows: Cell[][],
  opts: { rowTone?: (i: number) => Tone | undefined; freeze?: boolean; filter?: boolean; caption?: string } = {},
): number {
  let r = startRow;
  if (opts.caption) {
    const c = ws.getCell(r, 1);
    c.value = opts.caption;
    c.font = { bold: true, size: 11.5, color: { argb: SLATE_900 } };
    r += 1;
  }
  const head = ws.getRow(r);
  columns.forEach((col, i) => {
    const cell = head.getCell(i + 1);
    cell.value = col.header;
    cell.font = { bold: true, size: 10, color: { argb: "FF312E81" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: INDIGO_100 } };
    cell.alignment = { vertical: "middle", wrapText: true, horizontal: col.kind && col.kind !== "text" ? "right" : "left" };
    cell.border = { bottom: { style: "thin", color: { argb: "FFC7D2FE" } } };
    const w = ws.getColumn(i + 1);
    w.width = Math.max(w.width ?? 0, col.width ?? Math.min(40, Math.max(12, col.header.length + 3)));
  });
  head.height = 22;
  const headRow = r;
  rows.forEach((vals, idx) => {
    const row = ws.getRow(headRow + 1 + idx);
    const tone = opts.rowTone?.(idx);
    vals.forEach((v, i) => {
      const cell = row.getCell(i + 1);
      cell.value = v === undefined || v === "" ? null : v;
      const kind = columns[i]?.kind;
      if (kind === "money") cell.numFmt = MONEY;
      cell.alignment = { vertical: "top", wrapText: kind === "text" || !kind, horizontal: kind && kind !== "text" ? "right" : "left" };
      cell.font = { size: 10, color: { argb: tone ? TONE[tone].font : SLATE_900 } };
      const fill = tone ? TONE[tone].fill : idx % 2 ? ZEBRA : undefined;
      if (fill) cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: fill } };
    });
  });
  const last = headRow + rows.length;
  if (opts.filter !== false && rows.length) ws.autoFilter = { from: { row: headRow, column: 1 }, to: { row: last, column: columns.length } };
  if (opts.freeze) ws.views = [{ state: "frozen", ySplit: headRow, xSplit: 0 }];
  return last + 2;
}

/** KPI cards laid out like the dashboard: label, big value, hint; `perRow` cards per row. */
export function addCards(ws: ExcelJS.Worksheet, startRow: number, cards: { label: string; value: Cell; hint?: string; tone?: Tone; money?: boolean }[], perRow = 4): number {
  const W = 2; // each card spans 2 columns
  for (let c = 1; c <= perRow * W; c++) ws.getColumn(c).width = Math.max(ws.getColumn(c).width ?? 0, 16);
  cards.forEach((card, i) => {
    const r0 = startRow + Math.floor(i / perRow) * 4;
    const c0 = (i % perRow) * W + 1;
    const tone = TONE[card.tone ?? "indigo"];
    const put = (dr: number, value: Cell, font: Partial<ExcelJS.Font>, height?: number) => {
      ws.mergeCells(r0 + dr, c0, r0 + dr, c0 + W - 1);
      const cell = ws.getCell(r0 + dr, c0);
      cell.value = value ?? "—";
      cell.font = font;
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: tone.fill } };
      cell.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
      if (card.money && dr === 1 && typeof value === "number") cell.numFmt = MONEY;
      if (height) ws.getRow(r0 + dr).height = height;
    };
    put(0, card.label, { size: 9.5, bold: true, color: { argb: tone.font } }, 18);
    put(1, card.value, { size: 18, bold: true, color: { argb: SLATE_900 } }, 30);
    put(2, card.hint ?? "", { size: 9, color: { argb: SLATE_500 } }, 16);
  });
  return startRow + Math.ceil(cards.length / perRow) * 4 + 1;
}

export async function workbookResponse(wb: ExcelJS.Workbook, filename: string) {
  const buf = await wb.xlsx.writeBuffer();
  return new Response(new Uint8Array(buf as ArrayBuffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
