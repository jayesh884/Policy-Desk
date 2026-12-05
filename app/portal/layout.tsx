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
    "inline-flex h-10 items-center gap-1.5 rounded-full border border-stone-300 bg-white px-3 text-sm font-medium text-stone-700 transition-colors sm:px-3";
  return (
    <div lang={lang} className="theme-site flex min-h-dvh flex-col bg-paper text-stone-800">
      <header className="sticky top-0 z-30 border-b border-stone-200 bg-paper/90 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-4xl items-center justify-between gap-2 px-4">
          <Link href="/portal" className="flex min-w-0 items-center gap-2.5">
            <LogoMark className="h-8 w-8" color="#113b33" />
            <span className="hidden truncate font-display text-lg font-medium text-stone-900 min-[420px]:inline">{t.portalTitle}</span>
          </Link>
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <LanguageSwitcher lang={lang} label={t.language} />
            <Link href="/" className={`${btn} hover:border-brand-300 hover:text-brand-800`} aria-label={t.home}>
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
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] md:py-10">{children}</main>
      <footer className="border-t border-stone-200 bg-white/60 px-4 py-4 text-center text-xs text-stone-500">{t.footer}</footer>
    </div>
  );
}
