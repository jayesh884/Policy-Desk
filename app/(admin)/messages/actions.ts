"use server";

import { revalidatePath } from "next/cache";
import { requireAdminAction } from "@/lib/auth/admin";
import { writeAudit } from "@/lib/services/audit";
import { DEFAULT_TEMPLATES, IMAGE_KINDS, TEMPLATE_KINDS, type ImageKind, type TemplateKind } from "@/lib/messages/templates";
import { MESSAGE_BUCKET } from "@/lib/messages/server";
import type { ActionResult } from "@/app/(admin)/customers/actions";

const LANGS = ["en", "hi", "gu"] as const;
type L = (typeof LANGS)[number];
const isKind = (k: string): k is TemplateKind => (TEMPLATE_KINDS as string[]).includes(k);
const isLang = (l: string): l is L => (LANGS as readonly string[]).includes(l);
const isImageKind = (k: string): k is ImageKind => (IMAGE_KINDS as string[]).includes(k);

function refresh() {
  for (const p of ["/messages", "/reminders", "/benefits", "/dashboard"]) revalidatePath(p);
}

/** Saves a template; saving the default text again removes the override. */
export async function saveTemplateAction(kind: string, lang: string, body: string): Promise<ActionResult> {
  if (!isKind(kind) || !isLang(lang)) return { ok: false, error: "Unknown template" };
  const text = body.replace(/\r\n/g, "\n").trim();
  if (!text) return { ok: false, error: "The message cannot be empty." };
  if (text.length > 4000) return { ok: false, error: "Keep the message under 4000 characters." };
  try {
    const ctx = await requireAdminAction();
    const isDefault = text === DEFAULT_TEMPLATES[kind][lang].trim();
    const { error } = isDefault
      ? await ctx.supabase.from("message_templates").delete().eq("kind", kind).eq("lang", lang)
      : await ctx.supabase.from("message_templates").upsert({ kind, lang, body: text, updated_at: new Date().toISOString(), updated_by: ctx.userId });
    if (error) return { ok: false, error: error.message };
    await writeAudit(ctx, "message_template.saved", null, null, { kind, lang, default: isDefault });
    refresh();
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

export async function resetTemplateAction(kind: string, lang: string): Promise<ActionResult> {
  if (!isKind(kind) || !isLang(lang)) return { ok: false, error: "Unknown template" };
  try {
    const ctx = await requireAdminAction();
    const { error } = await ctx.supabase.from("message_templates").delete().eq("kind", kind).eq("lang", lang);
    if (error) return { ok: false, error: error.message };
    await writeAudit(ctx, "message_template.reset", null, null, { kind, lang });
    refresh();
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

const TYPES: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };

/** Uploads (or replaces) the image sent with one reminder type. */
export async function uploadMessageImageAction(form: FormData): Promise<ActionResult> {
  const kind = String(form.get("kind") ?? "");
  const file = form.get("file");
  if (!isImageKind(kind)) return { ok: false, error: "Unknown reminder type" };
  if (!(file instanceof File) || !file.size) return { ok: false, error: "Choose an image first." };
  const ext = TYPES[file.type];
  if (!ext) return { ok: false, error: "Use a PNG, JPG or WebP image." };
  if (file.size > 3 * 1024 * 1024) return { ok: false, error: "The image must be 3 MB or smaller." };
  try {
    const ctx = await requireAdminAction();
    const { data: old } = await ctx.supabase.from("message_images").select("storage_path, overlay").eq("kind", kind).maybeSingle();
    const path = `${kind}/${Date.now()}.${ext}`;
    const { error: upErr } = await ctx.supabase.storage.from(MESSAGE_BUCKET).upload(path, file, { contentType: file.type, upsert: false });
    if (upErr) return { ok: false, error: upErr.message };
    const { error } = await ctx.supabase
      .from("message_images")
      .upsert({ kind, storage_path: path, overlay: old?.overlay ?? true, updated_at: new Date().toISOString(), updated_by: ctx.userId });
    if (error) return { ok: false, error: error.message };
    if (old?.storage_path) await ctx.supabase.storage.from(MESSAGE_BUCKET).remove([old.storage_path as string]);
    await writeAudit(ctx, "message_image.uploaded", null, null, { kind, bytes: file.size });
    refresh();
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

export async function setMessageImageOverlayAction(kind: string, overlay: boolean): Promise<ActionResult> {
  if (!isImageKind(kind)) return { ok: false, error: "Unknown reminder type" };
  try {
    const ctx = await requireAdminAction();
    const { error } = await ctx.supabase.from("message_images").update({ overlay, updated_at: new Date().toISOString() }).eq("kind", kind);
    if (error) return { ok: false, error: error.message };
    refresh();
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

export async function removeMessageImageAction(kind: string): Promise<ActionResult> {
  if (!isImageKind(kind)) return { ok: false, error: "Unknown reminder type" };
  try {
    const ctx = await requireAdminAction();
    const { data: old } = await ctx.supabase.from("message_images").select("storage_path").eq("kind", kind).maybeSingle();
    const { error } = await ctx.supabase.from("message_images").delete().eq("kind", kind);
    if (error) return { ok: false, error: error.message };
    if (old?.storage_path) await ctx.supabase.storage.from(MESSAGE_BUCKET).remove([old.storage_path as string]);
    await writeAudit(ctx, "message_image.removed", null, null, { kind });
    refresh();
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}
