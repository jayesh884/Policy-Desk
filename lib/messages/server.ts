import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Lang } from "@/lib/i18n/portal";
import { DEFAULT_TEMPLATES, TEMPLATE_KINDS, type ImageKind, type MessageKit, type TemplateKind, type TemplateSet } from "./templates";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyClient = SupabaseClient<any, any, any>;

export const MESSAGE_BUCKET = "message-images";

/** Templates (defaults + saved edits) and signed URLs (2 h) for the reminder images. */
export async function loadMessageKit(supabase: AnyClient): Promise<MessageKit & { edited: Set<string>; paths: Partial<Record<ImageKind, string>> }> {
  const [{ data: rows }, { data: imgs }] = await Promise.all([
    supabase.from("message_templates").select("kind, lang, body"),
    supabase.from("message_images").select("kind, storage_path, overlay"),
  ]);
  const templates = Object.fromEntries(TEMPLATE_KINDS.map((k) => [k, { ...DEFAULT_TEMPLATES[k] }])) as TemplateSet;
  const edited = new Set<string>();
  for (const r of rows ?? []) {
    const k = r.kind as TemplateKind;
    if (templates[k]) {
      templates[k][r.lang as Lang] = r.body as string;
      edited.add(`${k}:${r.lang}`);
    }
  }
  const images: MessageKit["images"] = {};
  const paths: Partial<Record<ImageKind, string>> = {};
  if (imgs?.length) {
    const { data: signed } = await supabase.storage.from(MESSAGE_BUCKET).createSignedUrls(
      imgs.map((i) => i.storage_path as string),
      7200,
    );
    imgs.forEach((i, idx) => {
      const url = signed?.[idx]?.signedUrl;
      if (!url) return;
      images[i.kind as ImageKind] = { url, overlay: !!i.overlay };
      paths[i.kind as ImageKind] = i.storage_path as string;
    });
  }
  return { templates, images, edited, paths };
}
