import Link from "next/link";
import { Home, LogOut } from "lucide-react";
import { LogoMark } from "@/components/site/logo";
import { LanguageSwitcher } from "@/components/portal/language-switcher";
import { getCustomerSession } from "@/lib/auth/customer-session";
import { getPortalLang } from "@/lib/i18n/server";
import { portalLogoutAction } from "./actions";

export const metadata = { title: { default: "Policy portal", template: "%s · Policy portal" } };
export const dynamic = "force-dynamic";

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const [session, { lang, t }] = await Promise.all([getCustomerSession(), getPortalLang()]);
  const btn =
    "inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-sm font-semibold text-slate-700 shadow-sm transition-colors sm:px-3";
  return (
    <div lang={lang} className="bg-soft-mesh flex min-h-dvh flex-col">
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 backdrop-blur-lg">
        <div className="mx-auto flex h-14 max-w-3xl items-center justify-between gap-2 px-4">
          <Link href="/portal" className="flex min-w-0 items-center gap-2.5">
            <LogoMark className="h-8 w-8" />
            <span className="hidden truncate text-[15px] font-bold tracking-tight text-slate-900 min-[420px]:inline">{t.portalTitle}</span>
          </Link>
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <LanguageSwitcher lang={lang} label={t.language} />
            <Link href="/" className={`${btn} hover:border-indigo-200 hover:text-indigo-700`} aria-label={t.home}>
              <Home className="h-4 w-4" /> <span className="hidden sm:inline">{t.home}</span>
            </Link>
            {session && (
              <form action={portalLogoutAction}>
                <button type="submit" className={`${btn} hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700`} aria-label={t.logout}>
                  <LogOut className="h-4 w-4" /> <span className="hidden sm:inline">{t.logout}</span>
                </button>
              </form>
            )}
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] md:py-10">{children}</main>
      <footer className="border-t border-slate-200/80 px-4 py-4 text-center text-xs text-slate-400">{t.footer}</footer>
    </div>
  );
}
