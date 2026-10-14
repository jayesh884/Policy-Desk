import Link from "next/link";
import { ChevronRight, LogOut } from "lucide-react";
import { NAV_SECTIONS } from "@/components/layout/nav-config";
import { PageHeader } from "@/components/ui/misc";
import { signOutAction } from "@/app/login/actions";

export const metadata = { title: "More" };

export default function MorePage() {
  return (
    <>
      <PageHeader title="More" description="All sections of the portal" />
      <div className="space-y-5">
        {NAV_SECTIONS.map((section) => (
          <section key={section.title}>
            <h2 className="mb-2 px-1 text-xs font-semibold uppercase tracking-wider text-slate-400">{section.title}</h2>
            <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200/70 bg-white shadow-[0_1px_2px_rgb(15_23_42/0.04)]">
              {section.items.map((item) => (
                <li key={item.href}>
                  <Link href={item.href} className="flex items-center gap-3 px-4 py-3.5 active:bg-slate-50">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                      <item.icon className="h-[18px] w-[18px]" />
                    </span>
                    <span className="flex-1 text-sm font-medium text-slate-800">{item.label}</span>
                    <ChevronRight className="h-4 w-4 text-slate-300" />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}

        <form action={signOutAction}>
          <button
            type="submit"
            className="flex w-full items-center gap-3 rounded-2xl border border-rose-100 bg-white px-4 py-3.5 text-left shadow-[0_1px_2px_rgb(15_23_42/0.04)] active:bg-rose-50"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
              <LogOut className="h-[18px] w-[18px]" />
            </span>
            <span className="flex-1 text-sm font-semibold text-rose-600">Sign out</span>
          </button>
        </form>
      </div>
    </>
  );
}
