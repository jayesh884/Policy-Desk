import type { MessageImage } from "./templates";

/*
 * Sending a WhatsApp message with an optional image, without the paid WhatsApp Business API:
 * the customer's chat always opens with the text filled in; on a computer the image is copied
 * to the clipboard (Ctrl+V in the chat attaches it), on a phone it can be saved to the gallery.
 * wa.me links can carry text only; WhatsApp does not accept image attachments through links.
 */

const blobs = new Map<string, Promise<Blob>>();

/** Starts downloading a reminder image so composing it later is instant. */
export function preloadImage(url: string): Promise<Blob> {
  let p = blobs.get(url);
  if (!p) {
    p = fetch(url).then((r) => {
      if (!r.ok) throw new Error(`Image not available (${r.status})`);
      return r.blob();
    });
    p.catch(() => blobs.delete(url));
    blobs.set(url, p);
  }
  return p;
}

function fontFamily(): string {
  try {
    return getComputedStyle(document.body).fontFamily || "sans-serif";
  } catch {
    return "sans-serif";
  }
}

/** The image as PNG; with `overlay`, a dark band at the bottom with the customer's name and details. */
export async function composeImage(img: MessageImage, lines: string[]): Promise<Blob> {
  const bmp = await createImageBitmap(await preloadImage(img.url));
  const W = Math.min(1080, bmp.width);
  const H = Math.round((bmp.height * W) / bmp.width);
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(bmp, 0, 0, W, H);

  if (img.overlay && lines.length) {
    const ff = fontFamily();
    const pad = Math.round(W * 0.05);
    const big = Math.round(W * 0.055);
    const small = Math.round(W * 0.034);
    const bandH = pad * 1.6 + big + (lines.length > 1 ? small * 1.6 : 0);
    const g = ctx.createLinearGradient(0, H - bandH * 1.5, 0, H);
    g.addColorStop(0, "rgba(15,23,42,0)");
    g.addColorStop(0.35, "rgba(15,23,42,0.72)");
    g.addColorStop(1, "rgba(15,23,42,0.9)");
    ctx.fillStyle = g;
    ctx.fillRect(0, H - bandH * 1.5, W, bandH * 1.5);
    ctx.fillStyle = "#ffffff";
    ctx.textBaseline = "alphabetic";
    const fit = (text: string, size: number, weight: number) => {
      let s = size;
      ctx.font = `${weight} ${s}px ${ff}`;
      while (ctx.measureText(text).width > W - pad * 2 && s > 12) ctx.font = `${weight} ${(s -= 2)}px ${ff}`;
    };
    let y = H - pad - (lines.length > 1 ? small * 1.6 : 0);
    fit(lines[0], big, 700);
    ctx.fillText(lines[0], pad, y);
    if (lines[1]) {
      y += small * 1.6;
      ctx.globalAlpha = 0.9;
      fit(lines[1], small, 500);
      ctx.fillText(lines[1], pad, y);
      ctx.globalAlpha = 1;
    }
  }
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Could not create the image"))), "image/png"));
}

export function whatsappLink(text: string, mobile?: string | null): string {
  const to = mobile && /^[6-9]\d{9}$/.test(mobile) ? `91${mobile}` : "";
  return `https://wa.me/${to}?text=${encodeURIComponent(text)}`;
}

export type SendResult = "opened" | "opened-image-copied" | "opened-image-not-attached";

/**
 * Opens the customer's own WhatsApp chat with the text filled in. Call from a click handler.
 * Computer: the image is copied to the clipboard first (Ctrl+V in the chat attaches it).
 * Phone: the chat opens straight away (phones block pop-ups that wait for anything); the
 * caller offers "Save image" so it can be attached from the gallery.
 */
export async function sendWhatsApp(o: { text: string; mobile?: string | null; image?: MessageImage | null; overlay?: string[] }): Promise<SendResult> {
  const link = whatsappLink(o.text, o.mobile);
  const touch = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
  if (!o.image || touch) {
    window.open(link, "_blank", "noopener,noreferrer");
    return o.image ? "opened-image-not-attached" : "opened";
  }
  // Computer: copy first (needs this tab focused), then open the chat.
  let copied = false;
  try {
    await navigator.clipboard.write([new ClipboardItem({ "image/png": composeImage(o.image, o.overlay ?? []) })]);
    copied = true;
  } catch {
    copied = false;
  }
  window.open(link, "_blank", "noopener,noreferrer");
  return copied ? "opened-image-copied" : "opened-image-not-attached";
}

/** Saves the composed image (fallback when the clipboard is not available). */
export async function downloadImage(image: MessageImage, overlay: string[], name = "message.png") {
  const blob = await composeImage(image, overlay);
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
