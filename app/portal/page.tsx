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
    <div className="stagger md:grid md:grid-cols-[1.05fr_1fr] md:items-center md:gap-8">
      {/* Phone hero: full-bleed gradient with the title; the form card overlaps its bottom edge */}
      <section className="relative -mx-4 -mt-6 overflow-hidden rounded-b-[28px] bg-brand-900 px-5 pb-16 pt-6 text-white md:hidden">
        <div aria-hidden className="absolute -right-16 -top-16 h-48 w-48 rounded-full border-[22px] border-white/[0.06]" />
        <span className="relative inline-flex items-center gap-1.5 text-xs font-medium text-marigold-300">
          <ShieldCheck className="h-3.5 w-3.5" /> {t.heroBadge}
        </span>
        <div className="relative mt-4 flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <h1 className="font-display text-[28px] font-medium leading-[1.12]">{t.viewPolicies}</h1>
            <p className="mt-2 text-[13px] leading-relaxed text-brand-100/80">{t.signInSubtitle}</p>
          </div>
          <div className="w-[118px] shrink-0 rotate-[3deg] rounded-2xl bg-white p-1.5 shadow-[0_18px_40px_-12px_rgb(0_0_0/0.45)]">
            <Image src="/illustrations/policy-status.webp" alt="" width={1400} height={933} priority sizes="120px" className="h-auto w-full rounded-xl" />
          </div>
        </div>
      </section>

      {/* Illustration + promise (tablets and up) */}
      <section className="relative mb-5 hidden overflow-hidden rounded-3xl bg-brand-900 p-4 text-white md:mb-0 md:block md:p-7">
        <div aria-hidden className="absolute -right-20 -top-20 h-56 w-56 rounded-full border-[24px] border-white/[0.06]" />
        <span className="relative inline-flex items-center gap-1.5 text-sm font-medium text-marigold-300">
          <ShieldCheck className="h-3.5 w-3.5" /> {t.heroBadge}
        </span>
        <h2 className="relative mt-3 font-display text-xl font-medium leading-tight md:text-[30px]">{t.heroTitle}</h2>
        <div className="relative mx-auto mt-3 max-w-[360px] overflow-hidden rounded-2xl bg-white p-2 md:mt-5 md:max-w-none">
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
            <li key={f.text} className="flex items-center gap-3 text-[15px] text-brand-100/90">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/[0.08] text-marigold-300 ring-1 ring-white/10">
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
          <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-full bg-marigold-100">
            <ShieldCheck className="h-5 w-5 text-marigold-700" />
          </div>
          <h1 className="font-display text-3xl font-medium text-stone-900">{t.viewPolicies}</h1>
          <p className="mt-1.5 leading-relaxed text-stone-600">{t.signInSubtitle}</p>
        </div>

        <div className="rounded-3xl bg-white p-5 shadow-[0_30px_70px_-40px_rgb(17_59_51/0.55)] ring-1 ring-stone-200 sm:p-7 md:shadow-[0_24px_60px_-44px_rgb(17_59_51/0.5)]">
          <StartForm lang={lang} />
        </div>

        <ul className="mt-5 grid grid-cols-3 gap-2 md:hidden">
          {features.map((f) => (
            <li key={f.text} className="flex flex-col items-center gap-2 rounded-2xl bg-white px-2 py-3 text-center text-xs font-medium leading-snug text-stone-600 ring-1 ring-stone-200">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-50 text-brand-700">
                <f.icon className="h-[18px] w-[18px]" />
              </span>
              {f.text}
            </li>
          ))}
        </ul>

        <p className="mt-4 flex items-start gap-2 text-xs text-stone-500">
          <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-stone-400" />
          <span>
            {t.cantSignIn(AGENT.name)}{" "}
            <a href={`tel:+91${AGENT.phones[0]}`} className="font-semibold text-brand-800 underline decoration-brand-200 underline-offset-4">
              {formatPhone(AGENT.phones[0])}
            </a>
          </span>
        </p>
      </section>
    </div>
  );
}
