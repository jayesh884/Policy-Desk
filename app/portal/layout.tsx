import Link from "next/link";
import { ShieldCheck } from "lucide-react";

export const metadata = { title: { default: "Policy portal", template: "%s · Policy portal" } };
export const dynamic = "force-dynamic";

export default function PortalLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="bg-soft-mesh flex min-h-dvh flex-col">
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 backdrop-blur-lg">
        <div className="mx-auto flex h-14 max-w-3xl items-center px-4">
          <Link href="/portal" className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500 to-sky-500 text-white shadow-sm">
              <ShieldCheck className="h-4 w-4" />
            </span>
            <span className="text-[15px] font-bold tracking-tight text-slate-900">Policy portal</span>
          </Link>
        </div>
      </header>
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] md:py-10">{children}</main>
      <footer className="border-t border-slate-200/80 px-4 py-4 text-center text-xs text-slate-400">
        Information is provided by your LIC agent&apos;s office from LIC documents. This is not an official LIC of India website.
      </footer>
    </div>
  );
}
