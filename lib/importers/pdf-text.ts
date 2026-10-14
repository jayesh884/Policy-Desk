import "server-only";

export interface PdfPageText {
  page: number;
  lines: string[];
}

interface TextItem {
  str: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Extracts text lines from a PDF, rebuilding table rows from item positions.
 * Items whose baselines are within a small tolerance are treated as one line,
 * ordered left to right, with a space inserted wherever there is a visible gap.
 */
export async function extractPdfLines(buffer: ArrayBuffer): Promise<PdfPageText[]> {
  const { getDocumentProxy } = await import("unpdf");
  const pdf = await getDocumentProxy(new Uint8Array(buffer));
  const pages: PdfPageText[] = [];

  try {
    for (let p = 1; p <= pdf.numPages; p++) {
      const page = await pdf.getPage(p);
      const content = await page.getTextContent();
      const items: TextItem[] = [];
      for (const raw of content.items as Array<Record<string, unknown>>) {
        const str = typeof raw.str === "string" ? raw.str : "";
        if (!str.trim()) continue;
        const t = raw.transform as number[];
        items.push({
          str,
          x: t[4],
          y: t[5],
          width: Number(raw.width ?? 0),
          height: Math.abs(Number(raw.height ?? t[3] ?? 0)) || 8,
        });
      }

      // Top of page first, then left to right.
      items.sort((a, b) => b.y - a.y || a.x - b.x);
      const groups: TextItem[][] = [];
      for (const item of items) {
        const g = groups[groups.length - 1];
        const tolerance = Math.max(2, Math.min(item.height, 10) * 0.45);
        if (g && Math.abs(g[0].y - item.y) <= tolerance) g.push(item);
        else groups.push([item]);
      }

      const lines = groups.map((g) => {
        g.sort((a, b) => a.x - b.x);
        let line = "";
        let prevEnd = -Infinity;
        for (const it of g) {
          const gap = it.x - prevEnd;
          if (line && gap > 0.8) line += " ";
          line += it.str;
          prevEnd = it.x + it.width;
        }
        return line.replace(/\s+/g, " ").trim();
      });
      pages.push({ page: p, lines: lines.filter(Boolean) });
      page.cleanup();
    }
  } finally {
    await (pdf as unknown as { destroy?: () => Promise<void> }).destroy?.();
  }
  return pages;
}
