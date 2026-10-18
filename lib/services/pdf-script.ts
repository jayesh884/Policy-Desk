import "server-only";
import { readFileSync } from "node:fs";
import path from "node:path";
import * as fontkit from "fontkit";
import type { jsPDF } from "jspdf";
import type { CellHookData } from "jspdf-autotable";

/*
 * Hindi / Gujarati text in jsPDF.
 *
 * jsPDF's built-in fonts have no Indic glyphs and jsPDF cannot shape Indic scripts (matras,
 * conjuncts, reordering). So Indic runs are shaped with fontkit (Noto Sans Devanagari /
 * Gujarati, OpenType GSUB + GPOS) and drawn as filled vector outlines — exact and crisp at any
 * zoom. Everything else (names, numbers, Latin labels) stays normal Helvetica text.
 */

type RGB = [number, number, number];
const PT = 25.4 / 72; // pt → mm
const INDIC = /[ऀ-ॿ઀-૿‌‍]/;
// An Indic run: Indic letters, optionally joined to more Indic letters by spaces.
const RUNS = /[ऀ-ॿ઀-૿‌‍]+(?:[  ]+[ऀ-ॿ઀-૿‌‍]+)*/g;
// Indic glyphs look larger than Helvetica at the same point size.
const INDIC_SCALE = 0.92;

const fonts = new Map<string, fontkit.Font>();
function font(script: "deva" | "gujr", bold: boolean): fontkit.Font {
  const file = `NotoSans${script === "deva" ? "Devanagari" : "Gujarati"}-${bold ? "Bold" : "Regular"}.ttf`;
  let f = fonts.get(file);
  if (!f) {
    f = fontkit.create(readFileSync(path.join(process.cwd(), "lib", "assets", "fonts", file)));
    fonts.set(file, f);
  }
  return f;
}

export const hasIndic = (s: string) => INDIC.test(s);

type Part = { text: string; indic: boolean };
function split(s: string): Part[] {
  const out: Part[] = [];
  let last = 0;
  for (const m of s.matchAll(RUNS)) {
    if (m.index! > last) out.push({ text: s.slice(last, m.index), indic: false });
    out.push({ text: m[0], indic: true });
    last = m.index! + m[0].length;
  }
  if (last < s.length) out.push({ text: s.slice(last), indic: false });
  return out;
}

const scriptOf = (s: string) => (/[઀-૿]/.test(s) ? "gujr" : "deva");

export interface TextOpts {
  size: number;
  bold?: boolean;
  color?: RGB;
  align?: "left" | "right" | "center";
}

/** Draws and measures mixed Latin + Indic strings on a jsPDF document (unit: mm). */
export class PdfWriter {
  constructor(private doc: jsPDF) {}

  private latin(bold: boolean, size: number) {
    this.doc.setFont("helvetica", bold ? "bold" : "normal");
    this.doc.setFontSize(size);
  }

  /** Width in mm. */
  width(s: string, size: number, bold = false): number {
    let w = 0;
    for (const p of split(s)) {
      if (p.indic) {
        const f = font(scriptOf(p.text), bold);
        w += (f.layout(p.text).advanceWidth * size * INDIC_SCALE * PT) / f.unitsPerEm;
      } else {
        this.latin(bold, size);
        w += this.doc.getTextWidth(p.text);
      }
    }
    return w;
  }

  /** One line at baseline y. */
  text(s: string, x: number, y: number, o: TextOpts) {
    const bold = !!o.bold;
    const color = o.color ?? [15, 23, 42];
    if (!hasIndic(s)) {
      this.latin(bold, o.size);
      this.doc.setTextColor(...color);
      this.doc.text(s, x, y, o.align && o.align !== "left" ? { align: o.align } : undefined);
      return;
    }
    const total = this.width(s, o.size, bold);
    let px = o.align === "right" ? x - total : o.align === "center" ? x - total / 2 : x;
    const fill = this.doc.getFillColor();
    for (const p of split(s)) {
      if (!p.indic) {
        this.latin(bold, o.size);
        this.doc.setTextColor(...color);
        this.doc.text(p.text, px, y);
        px += this.doc.getTextWidth(p.text);
        continue;
      }
      const f = font(scriptOf(p.text), bold);
      const run = f.layout(p.text);
      const k = (o.size * INDIC_SCALE * PT) / f.unitsPerEm;
      this.doc.setFillColor(...color);
      for (let i = 0; i < run.glyphs.length; i++) {
        const pos = run.positions[i];
        this.glyph(run.glyphs[i], px + pos.xOffset * k, y - pos.yOffset * k, k);
        px += pos.xAdvance * k;
      }
    }
    this.doc.setFillColor(fill);
  }

  /** Several lines from the first baseline y; returns the y after the last line. */
  lines(lines: string[], x: number, y: number, o: TextOpts & { lineHeight?: number }): number {
    const lh = o.lineHeight ?? o.size * PT * 1.3;
    lines.forEach((l, i) => this.text(l, x, y + i * lh, o));
    return y + lines.length * lh;
  }

  /** Greedy word wrap to maxW mm. */
  wrap(s: string, maxW: number, size: number, bold = false): string[] {
    const out: string[] = [];
    for (const para of s.split("\n")) {
      let line = "";
      for (const word of para.split(/ +/)) {
        const next = line ? `${line} ${word}` : word;
        if (line && this.width(next, size, bold) > maxW) {
          out.push(line);
          line = word;
        } else line = next;
      }
      out.push(line);
    }
    return out;
  }

  private glyph(g: fontkit.Glyph, ox: number, oy: number, k: number) {
    const ops: { op: string; c: number[] }[] = [];
    let cx = 0;
    let cy = 0;
    const X = (v: number) => ox + v * k;
    const Y = (v: number) => oy - v * k;
    for (const c of g.path.commands) {
      const a = c.args;
      if (c.command === "moveTo" || c.command === "lineTo") {
        ops.push({ op: c.command === "moveTo" ? "m" : "l", c: [X(a[0]), Y(a[1])] });
        [cx, cy] = [a[0], a[1]];
      } else if (c.command === "quadraticCurveTo") {
        // Quadratic → cubic Bézier.
        const [qx, qy, ex, ey] = a;
        ops.push({ op: "c", c: [X(cx + (2 / 3) * (qx - cx)), Y(cy + (2 / 3) * (qy - cy)), X(ex + (2 / 3) * (qx - ex)), Y(ey + (2 / 3) * (qy - ey)), X(ex), Y(ey)] });
        [cx, cy] = [ex, ey];
      } else if (c.command === "bezierCurveTo") {
        ops.push({ op: "c", c: [X(a[0]), Y(a[1]), X(a[2]), Y(a[3]), X(a[4]), Y(a[5])] });
        [cx, cy] = [a[4], a[5]];
      } else ops.push({ op: "h", c: [] });
    }
    if (!ops.length) return;
    (this.doc as unknown as { path: (o: typeof ops) => jsPDF }).path(ops);
    this.doc.fill();
  }

  /**
   * autoTable hooks: cells with Indic text are sized from the shaped width (wrapped when the
   * column has a fixed width), left empty for autoTable and drawn by us afterwards.
   * Pass the table's own hooks as `then` so both run.
   */
  tableHooks(then: { didParseCell?: (d: CellHookData) => void; didDrawCell?: (d: CellHookData) => void } = {}) {
    const marked = new Map<unknown, { lines: string[]; size: number; bold: boolean; color: RGB; align: "left" | "right" | "center" }>();
    return {
      didParseCell: (d: CellHookData) => {
        then.didParseCell?.(d);
        const raw = d.cell.text.join(" ");
        if (!hasIndic(raw)) return;
        const st = d.cell.styles;
        const size = st.fontSize;
        const bold = st.fontStyle === "bold";
        const padH = d.cell.padding("horizontal");
        const padV = d.cell.padding("vertical");
        const fixed = typeof st.cellWidth === "number" ? st.cellWidth : null;
        const lines = fixed ? this.wrap(raw, fixed - padH, size, bold) : [raw];
        const w = Math.max(...lines.map((l) => this.width(l, size, bold)));
        st.minCellWidth = Math.max(Number(st.minCellWidth) || 0, w + padH + 0.6);
        st.minCellHeight = Math.max(Number(st.minCellHeight) || 0, lines.length * size * PT * 1.25 + padV);
        const tc = st.textColor;
        const color: RGB = Array.isArray(tc) ? (tc.slice(0, 3) as RGB) : typeof tc === "number" ? [tc, tc, tc] : [15, 23, 42];
        marked.set(d.cell, { lines, size, bold, color, align: (st.halign as "left" | "right" | "center") ?? "left" });
        d.cell.text = [""];
      },
      didDrawCell: (d: CellHookData) => {
        then.didDrawCell?.(d);
        const m = marked.get(d.cell);
        if (!m) return;
        const lh = m.size * PT * 1.25;
        const textH = m.lines.length * lh;
        const top = d.cell.styles.valign === "middle" ? d.cell.y + (d.cell.height - textH) / 2 : d.cell.y + d.cell.padding("top");
        const x =
          m.align === "right" ? d.cell.x + d.cell.width - d.cell.padding("right") : m.align === "center" ? d.cell.x + d.cell.width / 2 : d.cell.x + d.cell.padding("left");
        m.lines.forEach((l, i) => this.text(l, x, top + i * lh + m.size * PT * 0.95, { size: m.size, bold: m.bold, color: m.color, align: m.align }));
      },
    };
  }
}
