import type { ImportType } from "./types.ts";

export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;

const ALLOWED: Record<ImportType, { exts: string[]; label: string }> = {
  EXCEL_MASTER: { exts: [".xlsx", ".xls", ".csv"], label: "Excel (.xlsx, .xls) or CSV" },
  PREMIUM_DUE_LIST: { exts: [".pdf"], label: "PDF" },
  COMMISSION_BILL: { exts: [".pdf"], label: "PDF" },
};

function startsWith(bytes: Uint8Array, sig: number[]) {
  return sig.every((b, i) => bytes[i] === b);
}

/**
 * Validates name, size and magic bytes. The browser-supplied MIME type is
 * not trusted; the file content must match the extension.
 */
export function validateUpload(type: ImportType, name: string, bytes: Uint8Array): string | null {
  const lower = name.toLowerCase();
  const rule = ALLOWED[type];
  const ext = rule.exts.find((e) => lower.endsWith(e));
  if (!ext) return `Please upload a ${rule.label} file.`;
  if (bytes.byteLength === 0) return "The file is empty.";
  if (bytes.byteLength > MAX_UPLOAD_BYTES) return "The file is larger than 4 MB.";
  if (name.length > 200) return "The file name is too long.";

  const ok =
    ext === ".pdf"
      ? startsWith(bytes, [0x25, 0x50, 0x44, 0x46]) // %PDF
      : ext === ".xlsx"
        ? startsWith(bytes, [0x50, 0x4b, 0x03, 0x04]) // ZIP container
        : ext === ".xls"
          ? startsWith(bytes, [0xd0, 0xcf, 0x11, 0xe0]) // OLE2 compound file
          : !bytes.subarray(0, 4096).includes(0); // CSV: plain text, no NUL bytes
  return ok ? null : "The file content does not match its extension. Please upload the original file.";
}

export function safeStorageName(name: string): string {
  return name.replace(/[^A-Za-z0-9._-]+/g, "_").slice(-120) || "upload";
}

export function contentTypeFor(name: string): string {
  const lower = name.toLowerCase();
  if (lower.endsWith(".pdf")) return "application/pdf";
  if (lower.endsWith(".xlsx")) return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  if (lower.endsWith(".xls")) return "application/vnd.ms-excel";
  if (lower.endsWith(".csv")) return "text/csv";
  return "application/octet-stream";
}
