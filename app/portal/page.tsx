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
      <section className="relative -mx-4 -mt-6 overflow-hidden rounded-b-2xl bg-neutral-950 px-5 pb-16 pt-6 text-white md:hidden">
        <span className="relative inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-medium ring-1 ring-white/15">
          <ShieldCheck className="h-3.5 w-3.5" /> {t.heroBadge}
        </span>
        <div className="relative mt-4 flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <h1 className="text-[26px] font-semibold leading-[1.15] tracking-tight">{t.viewPolicies}</h1>
            <p className="mt-2 text-[13px] leading-relaxed text-neutral-400">{t.signInSubtitle}</p>
          </div>
          <div className="w-[118px] shrink-0 rotate-[3deg] rounded-2xl bg-white p-1.5 shadow-[0_18px_40px_-12px_rgb(0_0_0/0.45)]">
            <Image src="/illustrations/policy-status.webp" alt="" width={1400} height={933} priority sizes="120px" className="h-auto w-full rounded-xl" />
          </div>
        </div>
      </section>

      {/* Illustration + promise (tablets and up) */}
      <section className="relative mb-5 hidden overflow-hidden rounded-2xl border border-neutral-200 bg-white p-4 shadow-[0_1px_2px_rgb(0_0_0/0.03)] md:mb-0 md:block md:p-6">
        <span className="relative inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-[11px] font-medium text-neutral-700 ring-1 ring-neutral-200">
          <ShieldCheck className="h-3.5 w-3.5" /> {t.heroBadge}
        </span>
        <h2 className="relative mt-3 text-xl font-semibold leading-tight tracking-[-0.03em] text-neutral-950 md:text-[26px]">{t.heroTitle}</h2>
        <div className="relative mx-auto mt-3 max-w-[360px] overflow-hidden rounded-xl bg-neutral-50 p-2 ring-1 ring-neutral-200 md:mt-4 md:max-w-none [&_img]:grayscale">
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
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-neutral-200 bg-white text-neutral-900">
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
          <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-lg bg-neutral-950">
            <ShieldCheck className="h-5 w-5 text-white" />
          </div>
          <h1 className="text-2xl font-semibold tracking-[-0.03em] text-neutral-950">{t.viewPolicies}</h1>
          <p className="mt-1 text-sm leading-relaxed text-slate-500">{t.signInSubtitle}</p>
        </div>

        <div className="rounded-xl border border-neutral-200 bg-white p-5 shadow-[0_24px_60px_-28px_rgb(0_0_0/0.3)] md:shadow-[0_1px_2px_rgb(0_0_0/0.04)]">
          <StartForm lang={lang} />
        </div>

        <ul className="mt-5 grid grid-cols-3 gap-2 md:hidden">
          {features.map((f) => (
            <li key={f.text} className="flex flex-col items-center gap-2 rounded-lg bg-white px-2 py-3 text-center text-[11px] font-medium leading-snug text-neutral-600 ring-1 ring-neutral-200">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-neutral-50 text-neutral-900 ring-1 ring-neutral-200">
                <f.icon className="h-[18px] w-[18px]" />
              </span>
              {f.text}
            </li>
          ))}
        </ul>

        <p className="mt-4 flex items-start gap-2 text-xs text-slate-500">
          <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-neutral-400" />
          <span>
            {t.cantSignIn(AGENT.name)}{" "}
            <a href={`tel:+91${AGENT.phones[0]}`} className="font-medium text-neutral-950 underline decoration-neutral-300 underline-offset-4">
              {formatPhone(AGENT.phones[0])}
            </a>
          </span>
        </p>
      </section>
    </div>
  );
}
