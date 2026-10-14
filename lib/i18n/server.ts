import "server-only";
import { cookies } from "next/headers";
import { LANG_COOKIE, PORTAL_DICT, toLang, type Lang, type PortalDict } from "./portal";

export async function getPortalLang(): Promise<{ lang: Lang; t: PortalDict }> {
  const lang = toLang((await cookies()).get(LANG_COOKIE)?.value);
  return { lang, t: PORTAL_DICT[lang] };
}
