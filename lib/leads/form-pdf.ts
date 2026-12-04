import "server-only";
import { jsPDF } from "jspdf";
import { autoTable } from "jspdf-autotable";
import { formatDate } from "@/lib/utils/format";
import {
  allSections,
  isEmpty,
  isField,
  isHeading,
  isRepeat,
  sec,
  sectionsFor,
  visibleItems,
  type Ctx,
  type Field,
  type Item,
  type LeadData,
  type LeadKind,
  type Repeater,
  type Values,
} from "./schema";

/*
 * One compact, form-style layout for both lead PDFs:
 *  - blank: every question that can apply, with its condition, to print and fill by hand;
 *  - filled: the lead's answers written into the same form (only questions that apply).
 * Labels and answers share a line, several fields per row, so a lead fits in about two pages.
 * Built-in PDF fonts have no ₹ glyph, so amounts use "Rs.".
 */

export interface AgentInfo {
  name: string;
  code: string | null;
  mobile: string | null;
  branch: string | null;
  licence: string | null;
  licenceExpiry: string | null;
}
export type ImageLoader = (path: string) => Promise<{ data: Uint8Array; format: "JPEG" | "PNG" } | null>;

type RGB = [number, number, number];
const INK: RGB = [23, 23, 23];
const LABEL: RGB = [70, 70, 70];
const MUTED: RGB = [120, 120, 120];
const LINE: RGB = [160, 160, 160];
const SOFT: RGB = [220, 220, 220];
const BLUE: RGB = [37, 99, 235];
const ANSWER: RGB = [17, 42, 130]; // filled answers: dark blue, like pen
const RED: RGB = [220, 38, 38];

const M = 10; // page margin
const ROW = 5.4; // standard row height
const GAPX = 3.5; // gap between cells
const BOXW = 3.5; // character box width
const LABEL_PT = 6.9;
const ANSWER_PT = 8.2;
const CHARS: Partial<Record<Field["type"], number>> = { pan: 10, ifsc: 11, pin: 6, phone: 10, aadhaar4: 4, account: 18 };
const BLANK_ROWS: Record<string, number> = { policies: 2, list: 2, diseases: 2, members: 3 };
const NOT_FILLED = "NOT FILLED";
const lbl = (s: string) => s.replace(/₹/g, "Rs.");
/** Short condition for table headers: "if nominee is below 18" → "minor". */
const shortWhen = (w: string) => (w === "if nominee is below 18" ? "minor" : w.replace(/^if (any )?/, ""));
const nf = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 });

/** Every section and question that can apply to this kind of lead (for the blank form). */
function blankCtx(kind: LeadKind): Ctx {
  return { kind, data: { plan: { waiver: "Yes" }, personal: { gender: "Female" } } };
}
function appliesBlank(i: Item, ctx: Ctx): boolean {
  if (isHeading(i)) return !!i.heading;
  if (isRepeat(i)) return !i.repeat.show || !!i.repeat.when || i.repeat.show({}, ctx);
  if (i.kinds && !i.kinds.includes(ctx.kind)) return false;
  return !i.show || !!i.when || i.show({}, ctx);
}

export async function leadFormPdf(o: {
  kind: LeadKind;
  data: LeadData | null; // null = blank form
  agent: AgentInfo;
  createdAt?: string;
  maskAccount?: boolean;
  loadImage?: ImageLoader;
}): Promise<Uint8Array> {
  const filled = !!o.data;
  const ctx: Ctx = filled ? { kind: o.kind, data: o.data! } : blankCtx(o.kind);
  const child = o.kind === "CHILD";
  const doc = new jsPDF({ unit: "mm", format: "a4", compress: true });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const CW = W - 2 * M;
  let y = 0;

  const font = (size: number, style: "normal" | "bold" | "italic" = "normal", color: RGB = INK) => {
    doc.setFont("helvetica", style);
    doc.setFontSize(size);
    doc.setTextColor(...color);
  };
  const tw = (t: string, size: number, style: "normal" | "bold" | "italic" = "normal") => {
    doc.setFont("helvetica", style);
    doc.setFontSize(size);
    return doc.getTextWidth(t);
  };
  const ensure = (need: number) => {
    if (y + need > H - 13) {
      doc.addPage();
      y = 10;
    }
  };
  const tick = (x: number, base: number, on: boolean) => {
    doc.setDrawColor(...INK);
    doc.setLineWidth(0.25);
    doc.rect(x, base - 2.7, 3, 3);
    if (on) {
      doc.setDrawColor(...ANSWER);
      doc.setLineWidth(0.55);
      doc.line(x + 0.5, base - 1.2, x + 1.3, base - 0.2);
      doc.line(x + 1.3, base - 0.2, x + 2.7, base - 2.4);
    }
  };
  const boxes = (x: number, top: number, n: number, chars = "") => {
    doc.setDrawColor(...LINE);
    doc.setLineWidth(0.2);
    for (let i = 0; i < n; i++) {
      doc.rect(x + i * BOXW, top, BOXW, 4.6);
      if (chars[i]) {
        font(7.6, "bold", ANSWER);
        doc.text(chars[i], x + i * BOXW + BOXW / 2, top + 3.4, { align: "center" });
      }
    }
    return n * BOXW;
  };
  /** dd/mm/yyyy as boxes. */
  const dateBoxes = (x: number, top: number, iso?: string) => {
    const d = iso && /^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso.slice(8, 10) + iso.slice(5, 7) + iso.slice(0, 4) : "";
    let cx = x;
    cx += boxes(cx, top, 2, d.slice(0, 2)) + 1.2;
    cx += boxes(cx, top, 2, d.slice(2, 4)) + 1.2;
    cx += boxes(cx, top, 4, d.slice(4, 8));
    return cx - x;
  };
  const DATE_W = 8 * BOXW + 2.4;
  const underline = (x1: number, x2: number, base: number) => {
    doc.setDrawColor(...LINE);
    doc.setLineWidth(0.2);
    doc.setLineDashPattern([0.6, 0.6], 0);
    doc.line(x1, base + 0.9, x2, base + 0.9);
    doc.setLineDashPattern([], 0);
  };

  /* ───────────── Header ───────────── */
  const photoFields = [
    { section: "personal", label: child ? "Proposer" : "Photo" },
    ...(child ? [{ section: "child", label: "Child" }] : []),
  ];
  const PW = 21;
  const PH = 22.5;
  const photosW = photoFields.length * (PW + 3);
  doc.setFillColor(...BLUE);
  doc.rect(0, 0, W, 1.8, "F");
  font(12.5, "bold");
  doc.text(`LIC PROPOSAL DETAILS – ${child ? "CHILD POLICY (FORM 360)" : "ADULT POLICY (FORM 300)"}`, M, 10);
  font(7.4, "normal", MUTED);
  doc.text(
    filled
      ? `Proposal draft  ·  Lead date ${o.createdAt ? formatDate(o.createdAt) : "-"}  ·  Prepared ${formatDate(new Date().toISOString())}`
      : "Write in CAPITAL letters  ·  Tick the box that applies  ·  * required  ·  (blue) = only when it applies",
    M,
    14.5,
  );
  const a = o.agent;
  font(7.4, "bold", LABEL);
  doc.text(
    [`Agent: ${a.name}`, a.code ? `Code ${a.code}` : null, a.mobile ? `Mob ${a.mobile}` : null, a.branch ? `Branch ${a.branch}` : null, a.licence ? `Licence ${a.licence}` : null]
      .filter(Boolean)
      .join("   ·   "),
    M,
    19,
  );
  if (!filled) {
    font(7.4, "bold", LABEL);
    doc.text("Lead date", M, 25);
    dateBoxes(M + 13, 21.6);
  }
  // Photo boxes (top right).
  for (const [n, p] of photoFields.entries()) {
    const x = W - M - photosW + 3 + n * (PW + 3);
    doc.setDrawColor(...LINE);
    doc.setLineWidth(0.25);
    doc.rect(x, 4, PW, PH);
    const path = filled ? (sec(ctx, p.section).photo as { path?: string } | undefined)?.path : undefined;
    const img = path && o.loadImage ? await o.loadImage(path) : null;
    if (img) {
      const pr = doc.getImageProperties(img.data);
      const s = Math.min((PW - 1) / pr.width, (PH - 1) / pr.height);
      doc.addImage(img.data, img.format, x + (PW - pr.width * s) / 2, 4 + (PH - pr.height * s) / 2, pr.width * s, pr.height * s);
    } else {
      font(5.8, "normal", MUTED);
      doc.text(["Affix", "photo"], x + PW / 2, 4 + PH / 2 - 1, { align: "center" });
    }
    font(6, "bold", LABEL);
    doc.text(p.label, x + PW / 2, 4 + PH + 2.8, { align: "center" });
  }
  y = 33;
  doc.setDrawColor(...SOFT);
  doc.setLineWidth(0.3);
  doc.line(M, y - 1.5, W - M, y - 1.5);

  /* ───────────── Cells: one question = label + answer on a line ───────────── */
  interface Cell {
    w: number; // natural width
    h: number;
    full?: boolean; // takes the whole row
    heading?: boolean;
    draw: (x: number, top: number, w: number) => void;
  }
  const extraImages: { label: string; path: string }[] = [];

  function labelParts(f: Field) {
    const t = lbl(f.label) + (f.required || f.type === "yesno" ? "*" : "");
    const when = !filled && f.when ? ` (${f.when})` : "";
    return { t, when, w: tw(t, LABEL_PT, "bold") + (when ? tw(when, 6, "italic") : 0) + 1.6 };
  }
  function drawLabel(f: Field, x: number, base: number) {
    const { t, when } = labelParts(f);
    font(LABEL_PT, "bold", LABEL);
    doc.text(t, x, base);
    if (when) {
      const lw = tw(t, LABEL_PT, "bold");
      font(6, "italic", BLUE);
      doc.text(when, x + lw, base);
    }
  }
  const missing = (f: Field, v: Values) => filled && (f.required || f.type === "yesno") && !f.computed && isEmpty(v[f.key]);
  const redMissing = (x: number, base: number) => {
    font(6.4, "bold", RED);
    doc.text(NOT_FILLED, x, base);
  };

  function optionTicks(opts: readonly string[], chosen: (o: string) => boolean, x: number, base: number) {
    let cx = x;
    for (const op of opts) {
      tick(cx, base, chosen(op));
      font(6.8, "normal", INK);
      doc.text(op, cx + 3.8, base);
      cx += 3.8 + tw(op, 6.8) + 3;
    }
    return cx - x;
  }
  const optionsWidth = (opts: readonly string[]) => opts.reduce((s, op) => s + 3.8 + tw(op, 6.8) + 3, 0);

  function cellFor(f: Field, v: Values): Cell | null {
    if (f.type === "photo") {
      const p = (v[f.key] as { path?: string } | undefined)?.path;
      if (filled) {
        if (p) extraImages.push({ label: f.label, path: p });
        return null;
      }
      // Blank: "attached" tick instead of a photo box (keeps the form short).
      const lp = labelParts({ ...f, label: `${f.label} – copy attached`, required: false });
      return {
        w: lp.w + 5,
        h: ROW,
        draw: (x, top) => {
          drawLabel({ ...f, label: `${f.label} – copy attached`, required: false }, x, top + 4.1);
          tick(x + lp.w, top + 4.1, false);
        },
      };
    }
    if (f.key === "account2" || (f.computed && f.key === "bmi" && !filled)) return null;
    const lp = labelParts(f);
    const val = v[f.key];
    const base = (top: number) => top + 4.1;

    if (f.type === "yesno" || f.type === "check") {
      const opts = f.type === "check" ? ["Yes"] : ["Yes", "No"];
      const ow = optionsWidth(opts);
      const miss = missing(f, v);
      return {
        w: lp.w + ow + (miss ? tw(NOT_FILLED, 6.4, "bold") + 1 : 0),
        h: ROW,
        draw: (x, top) => {
          drawLabel(f, x, base(top));
          const used = optionTicks(opts, (op) => (f.type === "check" ? !!val : val === op), x + lp.w, base(top));
          if (miss) redMissing(x + lp.w + used, base(top));
        },
      };
    }
    if ((f.type === "select" || f.type === "multi") && f.options!.length <= 7 && optionsWidth(f.options!) <= 120) {
      const list: string[] = Array.isArray(val) ? val : val ? [String(val)] : [];
      const otherW = f.other ? 22 : 0;
      const miss = missing(f, v);
      return {
        w: lp.w + optionsWidth(f.options!) + otherW + (miss ? tw(NOT_FILLED, 6.4, "bold") + 1 : 0),
        h: ROW,
        draw: (x, top, w) => {
          drawLabel(f, x, base(top));
          const used = optionTicks(f.options!, (op) => list.includes(op), x + lp.w, base(top));
          if (f.other) {
            const ox = x + lp.w + used;
            const other = String(v[`${f.key}Other`] ?? "");
            if (filled && list.includes("Other") && other) {
              font(ANSWER_PT, "bold", ANSWER);
              doc.text(other.toUpperCase(), ox, base(top));
            } else if (!filled) underline(ox, Math.min(x + w, ox + 20), base(top));
          }
          if (miss) redMissing(x + lp.w + used, base(top));
        },
      };
    }
    // Long option lists: one per line (e.g. Jeevan Tarun options) or a line to write on.
    if ((f.type === "select" || f.type === "multi") && f.options!.length <= 6) {
      const list: string[] = Array.isArray(val) ? val : val ? [String(val)] : [];
      const lines = Math.ceil(f.options!.length / 2);
      return {
        w: CW,
        full: true,
        h: 4.6 + lines * 4.2,
        draw: (x, top) => {
          drawLabel(f, x, base(top));
          f.options!.forEach((op, n) => {
            const by = top + 8.6 + Math.floor(n / 2) * 4.2;
            const bx = x + 2 + (n % 2) * (CW / 2);
            tick(bx, by, list.includes(op));
            font(6.6, "normal", INK);
            doc.text(op, bx + 4, by);
          });
          if (missing(f, v)) redMissing(x + lp.w, base(top));
        },
      };
    }
    const n = CHARS[f.type];
    if (n && !(filled && f.type === "account" && o.maskAccount)) {
      const chars = filled && !isEmpty(val) ? String(val) : "";
      return {
        w: lp.w + n * BOXW,
        h: ROW,
        draw: (x, top) => {
          drawLabel(f, x, base(top));
          boxes(x + lp.w, top + 0.6, n, chars);
          if (missing(f, v)) redMissing(x + lp.w + n * BOXW + 1, base(top));
        },
      };
    }
    if (f.type === "date" && !f.computed) {
      return {
        w: lp.w + DATE_W,
        h: ROW,
        draw: (x, top) => {
          drawLabel(f, x, base(top));
          dateBoxes(x + lp.w, top + 0.6, filled ? (val as string | undefined) : undefined);
          if (missing(f, v)) redMissing(x + lp.w + DATE_W + 1, base(top));
        },
      };
    }

    // Written answer on a line.
    let text = "";
    if (filled) {
      if (f.computed) text = f.computed(v, ctx);
      else if (!isEmpty(val)) {
        const s = String(val).trim();
        text =
          f.type === "amount"
            ? nf.format(Number(s))
            : f.type === "account"
              ? `${"X".repeat(Math.max(0, s.length - 4))}${s.slice(-4)}`
              : f.type === "select" && f.other && s === "Other"
                ? `OTHER – ${String(v[`${f.key}Other`] ?? "").trim()}`
                : Array.isArray(val)
                  ? (val as string[]).join(", ")
                  : f.type === "email"
                    ? s
                    : s.toUpperCase();
      }
    }
    const min =
      f.type === "textarea" ? 70 : f.wide ? 78 : f.computed ? 14 : f.type === "number" || f.type === "decimal" ? 14 : f.type === "amount" ? 26 : f.type === "email" ? 44 : f.type === "select" ? 46 : f.type === "upper" ? 34 : 28;
    const full = false;
    const prefix = f.type === "amount" ? "Rs. " : "";
    // Long answers wrap: measure against the width the answer will get.
    const answerW = (w: number) => w - lp.w - tw(prefix, 7) - 1;
    const wrap = (w: number) => (text ? (doc.setFont("helvetica", "bold"), doc.setFontSize(ANSWER_PT), doc.splitTextToSize(text, answerW(w)) as string[]) : []);
    const est = full ? CW : lp.w + min;
    const lines = Math.max(1, wrap(est).length);
    return {
      w: full ? CW : lp.w + Math.max(min, Math.min(text ? tw(text, ANSWER_PT, "bold") + 3 : 0, 110)),
      h: ROW + (lines - 1) * 3.4,
      full,
      draw: (x, top, w) => {
        drawLabel(f, x, base(top));
        const ax = x + lp.w;
        if (prefix) {
          font(7, "normal", MUTED);
          doc.text(prefix, ax, base(top));
        }
        const px = ax + tw(prefix, 7);
        underline(px, x + w, base(top));
        if (text) {
          font(ANSWER_PT, "bold", ANSWER);
          wrap(w).forEach((ln, i) => doc.text(ln, px + 0.5, base(top) - 0.2 + i * 3.4));
        } else if (missing(f, v)) redMissing(px + 1, base(top));
        else if (f.computed && !filled) {
          font(6, "normal", MUTED);
          doc.text(f.key === "age" ? "yrs" : "", x + w - 1, base(top), { align: "right" });
        }
      },
    };
  }

  /** Places cells in rows; spare width goes to each cell's answer line. */
  function flow(cells: Cell[]) {
    let row: Cell[] = [];
    const flushRow = () => {
      if (!row.length) return;
      const h = Math.max(...row.map((c) => c.h));
      ensure(h);
      const used = row.reduce((s, c) => s + c.w, 0) + GAPX * (row.length - 1);
      const extra = row.length > 1 || !row[0].full ? (CW - used) / row.length : 0;
      let x = M;
      for (const c of row) {
        const w = c.full ? CW : c.w + Math.max(0, extra);
        c.draw(x, y, w);
        x += w + GAPX;
      }
      y += h + 0.3;
      row = [];
    };
    for (const c of cells) {
      if (c.full) {
        flushRow();
        row = [c];
        flushRow();
        continue;
      }
      const used = row.reduce((s, r) => s + r.w, 0) + GAPX * row.length;
      if (row.length && used + c.w > CW) flushRow();
      row.push(c);
    }
    flushRow();
  }

  function table(r: Repeater, rows: Values[]) {
    const cols = r.fields.filter((f): f is Field => isField(f) && f.type !== "photo" && f.type !== "signature" && !(f.computed && !filled));
    const used = filled ? cols.filter((c) => rows.some((row) => visibleItems([c], row, ctx).length)) : cols;
    const body: string[][] = filled
      ? rows.map((row, n) => [
          String(n + 1),
          ...used.map((c) => {
            if (!visibleItems([c], row, ctx).length) return "-";
            if (c.computed) return c.computed(row, ctx) || "-";
            const val = row[c.key];
            if (isEmpty(val)) return c.required ? NOT_FILLED : "-";
            if (c.type === "date") return formatDate(String(val));
            if (c.type === "amount") return `Rs. ${nf.format(Number(val))}`;
            if (c.other && val === "Other") return `Other – ${row[`${c.key}Other`] ?? ""}`;
            return String(val).toUpperCase();
          }),
        ])
      : Array.from({ length: BLANK_ROWS[r.key] ?? 2 }, (_, i) => {
          const seeded = r.seed?.(ctx)?.[i];
          return [String(i + 1), ...used.map((c) => (c.key === "relation" && seeded?.relation ? String(seeded.relation) : ""))];
        });
    if (filled && !rows.length) {
      ensure(ROW);
      font(LABEL_PT, "bold", LABEL);
      doc.text(`${lbl(r.label)}:`, M, y + 4.3);
      font(ANSWER_PT, "bold", ANSWER);
      doc.text("NONE", M + tw(`${lbl(r.label)}:`, LABEL_PT, "bold") + 2, y + 4.3);
      y += ROW + 0.6;
      return;
    }
    ensure(10 + body.length * 5.4);
    font(LABEL_PT, "bold", LABEL);
    doc.text(lbl(r.label), M, y + 3.2);
    if (!filled && r.when) {
      font(6, "italic", BLUE);
      doc.text(` (${r.when})`, M + tw(lbl(r.label), LABEL_PT, "bold"), y + 3.2);
    }
    autoTable(doc, {
      startY: y + 4.4,
      margin: { left: M, right: M, top: 10, bottom: 13 },
      theme: "grid",
      head: [["#", ...used.map((c) => lbl(c.label).replace("Relation with nominee", "Appointee relation") + (!filled && c.when ? ` (${shortWhen(c.when)})` : ""))]],
      body,
      styles: { font: "helvetica", fontSize: 7, cellPadding: { top: 0.9, bottom: 0.9, left: 1.2, right: 1.2 }, textColor: ANSWER, fontStyle: "bold", lineColor: LINE, lineWidth: 0.15, minCellHeight: 5.2, valign: "middle" },
      headStyles: { fillColor: [243, 244, 246], textColor: LABEL, fontStyle: "bold", fontSize: 6.1, minCellHeight: 4.6 },
      columnStyles: { 0: { cellWidth: 5, halign: "center", textColor: MUTED, fontStyle: "normal" } },
      didParseCell: (d) => {
        if (d.section === "body" && d.cell.raw === NOT_FILLED) {
          d.cell.styles.textColor = RED;
          d.cell.styles.fontSize = 6;
        }
      },
    });
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 1.4;
    if (filled)
      rows.forEach((row, n) =>
        r.fields.forEach((f) => {
          if (!isField(f) || f.type !== "photo") return;
          const p = (row[f.key] as { path?: string } | undefined)?.path;
          if (p) extraImages.push({ label: `${r.label} #${n + 1} – ${f.label}`, path: p });
        }),
      );
  }

  /* ───────────── Sections ───────────── */
  let sections = filled ? sectionsFor(ctx) : allSections(o.kind).filter((s) => !s.show || s.show(ctx));
  // Blank child form: the proposer's health screens (Premium Waiver Rider only) go last.
  const optional = new Set(!filled && child ? ["health", "habits", "familyHistory", "female"] : []);
  sections = [...sections.filter((s) => !optional.has(s.id)), ...sections.filter((s) => optional.has(s.id))];
  for (const [n, s] of sections.entries()) {
    if (optional.size && s.id === sections.find((x) => optional.has(x.id))?.id) {
      ensure(40);
      y += 2;
      doc.setDrawColor(...BLUE);
      doc.setLineWidth(0.4);
      doc.setLineDashPattern([1.2, 1], 0);
      doc.line(M, y, W - M, y);
      doc.setLineDashPattern([], 0);
      font(8, "bold", BLUE);
      doc.text("FILL THE SECTIONS BELOW ONLY IF PREMIUM WAIVER RIDER = YES", W / 2, y + 4.5, { align: "center" });
      y += 7.5;
    }
    ensure(s.items.some((i) => isRepeat(i)) && isRepeat(s.items[0]) ? 30 : 18);
    doc.setFillColor(239, 246, 255);
    doc.rect(M, y, CW, 5.2, "F");
    doc.setFillColor(...BLUE);
    doc.rect(M, y, 1, 5.2, "F");
    font(7.8, "bold", INK);
    doc.text(`${n + 1}. ${s.title(ctx).toUpperCase()}`, M + 2.6, y + 3.7);
    const note = !filled ? s.blankNote?.(o.kind) : null;
    if (note) {
      font(6.2, "italic", BLUE);
      doc.text(note, W - M - 1.5, y + 3.7, { align: "right" });
    }
    y += 6;

    const v = filled ? sec(ctx, s.id) : {};
    const items = filled ? visibleItems(s.items, v, ctx) : s.items.filter((i) => appliesBlank(i, ctx));
    let cells: Cell[] = [];
    let sign: Field | null = null;
    for (const i of items) {
      if (isHeading(i)) {
        // A sub-heading starts a new row, as a short blue label before its fields.
        const t = `${i.heading}:`;
        flow(cells);
        cells = [{ w: tw(t, 6.9, "bold") + 1, h: ROW, heading: true, draw: (x, top) => (font(6.9, "bold", BLUE), doc.text(t, x, top + 4.1)) }];
        continue;
      }
      if (isRepeat(i)) {
        flow(cells);
        cells = [];
        table(i.repeat, (v[i.repeat.key] as Values[]) ?? []);
        continue;
      }
      if (!isField(i)) continue;
      if (i.type === "signature") {
        sign = i;
        continue;
      }
      if (i.key === "photo" && (s.id === "personal" || s.id === "child")) continue; // in the header
      const c = cellFor(i, v);
      if (!c) continue;
      const prev = cells[cells.length - 1];
      if (c.full && prev?.heading && cells.length === 1) {
        c.full = false;
        c.w = CW - prev.w - GAPX;
      }
      cells.push(c);
    }
    flow(cells);

    if (sign) {
      // Signature box with the declaration beside it.
      ensure(20);
      const path = filled ? (v[sign.key] as { path?: string } | undefined)?.path : undefined;
      doc.setDrawColor(...LINE);
      doc.setLineWidth(0.25);
      doc.rect(M, y + 1, 70, 15);
      const img = path && o.loadImage ? await o.loadImage(path) : null;
      if (img) {
        const pr = doc.getImageProperties(img.data);
        const sc = Math.min(68 / pr.width, 13 / pr.height);
        doc.addImage(img.data, img.format, M + 1 + (68 - pr.width * sc) / 2, y + 2 + (13 - pr.height * sc) / 2, pr.width * sc, pr.height * sc);
      } else if (filled) redMissing(M + 2, y + 10);
      font(6.3, "normal", MUTED);
      doc.text(child ? "Signature of proposer" : "Signature of proposer / life assured", M + 35, y + 19, { align: "center" });
      font(7, "italic", LABEL);
      doc.text(
        doc.splitTextToSize(
          "I declare that the statements and answers given above are true and complete, and I have not withheld any information. I agree that these details may be used to fill my LIC proposal form.",
          CW - 78,
        ) as string[],
        M + 76,
        y + 5,
      );
      y += 21;
    }
    for (const msg of filled ? s.check?.(v, ctx) ?? [] : []) {
      ensure(5);
      font(6.8, "bold", RED);
      doc.text(msg, M, y + 3);
      y += 4.6;
    }
    y += 1.4;
  }

  /* ───────────── Attachments (filled: cheque, report card, disease reports) ───────────── */
  if (filled && extraImages.length && o.loadImage) {
    const size = 34;
    ensure(size + 14);
    doc.setFillColor(239, 246, 255);
    doc.rect(M, y, CW, 5.2, "F");
    font(7.8, "bold", INK);
    doc.text("ATTACHMENTS", M + 2.6, y + 3.7);
    y += 7;
    let x = M;
    for (const p of extraImages) {
      if (x + size > W - M) {
        x = M;
        y += size + 7;
        ensure(size + 7);
      }
      doc.setDrawColor(...SOFT);
      doc.rect(x, y, size, size);
      const img = await o.loadImage(p.path);
      if (img) {
        const pr = doc.getImageProperties(img.data);
        const sc = Math.min((size - 1) / pr.width, (size - 1) / pr.height);
        doc.addImage(img.data, img.format, x + (size - pr.width * sc) / 2, y + (size - pr.height * sc) / 2, pr.width * sc, pr.height * sc);
      }
      font(6, "normal", MUTED);
      doc.text((doc.splitTextToSize(p.label, size) as string[])[0], x, y + size + 3);
      x += size + 4;
    }
    y += size + 6;
  }

  /* ───────────── Footer ───────────── */
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setDrawColor(...SOFT);
    doc.setLineWidth(0.3);
    doc.line(M, H - 9, W - M, H - 9);
    font(6.6, "normal", MUTED);
    doc.text(`${a.name}${a.code ? ` · Agent code ${a.code}` : ""}${a.mobile ? ` · ${a.mobile}` : ""}  ·  Details for the LIC proposal form, not an LIC document`, M, H - 5.2);
    doc.text(`${child ? "Form 360" : "Form 300"} · Page ${i} of ${pages}`, W - M, H - 5.2, { align: "right" });
  }
  return new Uint8Array(doc.output("arraybuffer"));
}
