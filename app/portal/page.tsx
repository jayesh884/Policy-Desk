import Image from "next/image";
import { redirect } from "next/navigation";
import { CalendarDays, CalendarClock, FileDown, Lock, ShieldCheck } from "lucide-react";
import { getCustomerSession } from "@/lib/auth/customer-session";
import { getPortalLang } from "@/lib/i18n/server";
import { AGENT, formatPhone } from "@/lib/agent-profile";
import { StartForm } from "./start-form";

export const metadata = { title: "Sign in" };

export default async function PortalStartPage() {
  if (await getCustomerSession()) redirect("/portal/policies");
  const { lang, t } = await getPortalLang();
  const features = [
    { icon: CalendarClock, text: t.featDue },
    { icon: CalendarDays, text: t.featCalendar },
    { icon: FileDown, text: t.featPdf },
  ];

  return (
    <div className="animate-slide-up md:grid md:grid-cols-[1.05fr_1fr] md:items-center md:gap-8">
      {/* Phone hero: full-bleed gradient with the title; the form card overlaps its bottom edge */}
      <section className="relative -mx-4 -mt-6 overflow-hidden rounded-b-[2rem] bg-gradient-to-br from-indigo-600 via-indigo-500 to-sky-500 px-5 pb-16 pt-6 text-white md:hidden">
        <div aria-hidden className="pointer-events-none absolute -right-10 -top-14 h-44 w-44 rounded-full bg-white/15 blur-2xl" />
        <div aria-hidden className="pointer-events-none absolute -bottom-16 left-1/3 h-40 w-40 rounded-full bg-sky-300/30 blur-2xl" />
        <span className="relative inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-semibold ring-1 ring-white/25 backdrop-blur">
          <ShieldCheck className="h-3.5 w-3.5" /> {t.heroBadge}
        </span>
        <div className="relative mt-4 flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <h1 className="text-[26px] font-bold leading-[1.15] tracking-tight">{t.viewPolicies}</h1>
            <p className="mt-2 text-[13px] leading-relaxed text-indigo-100">{t.signInSubtitle}</p>
          </div>
          <div className="w-[118px] shrink-0 rotate-[3deg] rounded-2xl bg-white p-1.5 shadow-[0_18px_40px_-12px_rgb(15_23_42/0.45)]">
            <Image src="/illustrations/policy-status.webp" alt="" width={1400} height={933} priority sizes="120px" className="h-auto w-full rounded-xl" />
          </div>
        </div>
      </section>

      {/* Illustration + promise (tablets and up) */}
      <section className="relative mb-5 hidden overflow-hidden rounded-3xl border border-white bg-gradient-to-br from-white via-indigo-50/60 to-sky-50 p-4 shadow-[0_20px_50px_-24px_rgb(79_70_229/0.35)] md:mb-0 md:block md:p-6">
        <div aria-hidden className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-sky-200/40 blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute -bottom-20 -left-10 h-48 w-48 rounded-full bg-indigo-200/40 blur-3xl" />
        <span className="relative inline-flex items-center gap-1.5 rounded-full bg-white/90 px-3 py-1 text-[11px] font-semibold text-indigo-700 ring-1 ring-indigo-100">
          <ShieldCheck className="h-3.5 w-3.5" /> {t.heroBadge}
        </span>
        <h2 className="relative mt-3 text-xl font-bold leading-tight tracking-tight text-slate-900 md:text-[26px]">{t.heroTitle}</h2>
        <div className="relative mx-auto mt-3 max-w-[360px] overflow-hidden rounded-2xl bg-white p-2 shadow-sm ring-1 ring-slate-100 md:mt-4 md:max-w-none">
          <Image
            src="/illustrations/policy-status.webp"
            alt=""
            width={1400}
            height={933}
            priority
            sizes="(min-width: 768px) 380px, 90vw"
            className="h-auto w-full"
          />
        </div>
        <ul className="relative mt-4 hidden space-y-2.5 md:block">
          {features.map((f) => (
            <li key={f.text} className="flex items-center gap-3 text-sm text-slate-700">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-indigo-600 shadow-sm ring-1 ring-indigo-100">
                <f.icon className="h-4 w-4" />
              </span>
              {f.text}
            </li>
          ))}
        </ul>
      </section>

      {/* Sign-in */}
      <section className="relative z-10 -mt-10 md:mt-0">
        <div className="mb-5 hidden md:block">
          <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-sky-500 shadow-lg shadow-indigo-500/25">
            <ShieldCheck className="h-5 w-5 text-white" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">{t.viewPolicies}</h1>
          <p className="mt-1 text-sm leading-relaxed text-slate-500">{t.signInSubtitle}</p>
        </div>

        <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-[0_24px_60px_-24px_rgb(15_23_42/0.35)] md:rounded-2xl md:shadow-[0_20px_50px_-20px_rgb(15_23_42/0.18)]">
          <StartForm lang={lang} />
        </div>

        <ul className="mt-5 grid grid-cols-3 gap-2 md:hidden">
          {features.map((f) => (
            <li key={f.text} className="flex flex-col items-center gap-2 rounded-2xl bg-white/80 px-2 py-3 text-center text-[11px] font-medium leading-snug text-slate-600 ring-1 ring-slate-200/70">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-50 to-sky-50 text-indigo-600 ring-1 ring-indigo-100">
                <f.icon className="h-[18px] w-[18px]" />
              </span>
              {f.text}
            </li>
          ))}
        </ul>

        <p className="mt-4 flex items-start gap-2 text-xs text-slate-500">
          <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-400" />
          <span>
            {t.cantSignIn(AGENT.name)}{" "}
            <a href={`tel:+91${AGENT.phones[0]}`} className="font-medium text-indigo-600">
              {formatPhone(AGENT.phones[0])}
            </a>
          </span>
        </p>
      </section>
    </div>
  );
}
