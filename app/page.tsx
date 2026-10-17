import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  BadgeCheck,
  BellRing,
  Car,
  CheckCircle2,
  Clock,
  FileSearch,
  HandHeart,
  HeartPulse,
  Home as HomeIcon,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Umbrella,
  UserRound,
  Users,
  Wrench,
} from "lucide-react";
import { AGENT, INSURERS, formatPhone } from "@/lib/agent-profile";
import { SiteNav } from "@/components/site/site-nav";
import { CallbackForm } from "@/components/site/callback-form";
import { Logo } from "@/components/site/logo";
import { InsurerGrid, InsurerMarquee } from "@/components/site/insurer-logos";
import { CountUp, HeroBackdrop, Parallax, Reveal } from "@/components/site/motion";

export const metadata: Metadata = {
  title: { absolute: `${AGENT.name} — ${AGENT.designation} | LIC, Health & Vehicle Insurance, ${AGENT.city}` },
  description: `${AGENT.name}, ${AGENT.designation} in ${AGENT.city}. ${AGENT.yearsExperience}+ years helping families with LIC life insurance, Aditya Birla health insurance and vehicle & general insurance from leading insurers. ${AGENT.stats.lifeCustomers}+ life insurance customers.`,
  robots: { index: true, follow: true },
};

const fmt = (n: number) => `${n.toLocaleString("en-IN")}+`;
const WA = `https://wa.me/91${AGENT.phones[0]}?text=${encodeURIComponent("Hello Jayesh ji, I would like to know more about insurance plans.")}`;

const STATS = [
  { value: AGENT.yearsExperience, label: "Years of experience", icon: Clock },
  { value: AGENT.stats.lifeCustomers, label: "Life insurance customers", icon: Umbrella },
  { value: AGENT.stats.mediclaimCustomers, label: "Mediclaim customers", icon: HeartPulse },
  { value: AGENT.stats.generalCustomers, label: "General insurance customers", icon: Car },
];

const SERVICES = [
  {
    icon: Umbrella,
    tint: "from-indigo-500 to-violet-500",
    title: "Life Insurance — LIC",
    text: "LIC of India plans — term, endowment, money-back, child education and pension — plus Reliance Life, chosen around your family's goals.",
    points: ["Term & endowment plans", "Child & retirement planning", "Tax-saving guidance"],
  },
  {
    icon: HeartPulse,
    tint: "from-rose-500 to-pink-500",
    title: "Health Insurance — Aditya Birla",
    text: "Aditya Birla health insurance — individual, family floater and senior citizen cover so a medical emergency never becomes a financial one.",
    points: ["Family floater plans", "Senior citizen cover", "Cashless claim assistance"],
  },
  {
    icon: Car,
    tint: "from-sky-500 to-cyan-500",
    title: "Vehicle & General Insurance",
    text: "Car, two-wheeler and commercial vehicle cover from Digit, United India, Chola MS, Future Generali, National Insurance and more — with quick renewals and claim help.",
    points: ["Car & two-wheeler", "Commercial vehicles", "Renewals & claims"],
  },
  {
    icon: Wrench,
    tint: "from-emerald-500 to-teal-500",
    title: "Policy Servicing",
    text: "Everything after you buy: premium reminders, revival of lapsed policies, loans, nomination changes, maturity and claims.",
    points: ["Premium due reminders", "Revival & policy loans", "Maturity & claim support"],
  },
];

const WHY = [
  { icon: HandHeart, title: "Advice that fits you", text: "Plans are suggested after understanding your income, family and goals — not what's easiest to sell." },
  { icon: BellRing, title: "Never miss a premium", text: "Due dates are tracked for every policy, so you get a reminder before your policy can lapse." },
  { icon: FileSearch, title: "Claims, handled with you", text: "From documents to follow-ups, I stay with you through maturity and claim settlement." },
  { icon: Smartphone, title: "Your policy, online", text: "Check premium, F.U.P. and due dates any time on the customer portal with your policy number." },
  { icon: HomeIcon, title: "Doorstep service", text: "Meetings at your home or office in Vadodara, and quick help on call or WhatsApp." },
  { icon: BadgeCheck, title: "Transparent & honest", text: "Clear explanation of benefits, exclusions and costs before you sign anything." },
];

const STEPS = [
  { n: "01", title: "Talk", text: "A short call or meeting to understand your needs, family and budget." },
  { n: "02", title: "Plan", text: "A clear comparison of suitable plans with benefits and costs explained." },
  { n: "03", title: "Protect & service", text: "Policy issued, then ongoing reminders, servicing and claim support." },
];

function SectionHeading({ eyebrow, title, text, center = true }: { eyebrow: string; title: string; text?: string; center?: boolean }) {
  return (
    <div className={center ? "mx-auto max-w-2xl text-center" : "max-w-2xl"}>
      <p className="text-sm font-semibold uppercase tracking-[0.14em] text-indigo-600">{eyebrow}</p>
      <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">{title}</h2>
      {text && <p className="mt-3 text-base leading-relaxed text-slate-600 sm:text-lg">{text}</p>}
    </div>
  );
}

export default function PortfolioPage() {
  return (
    <div id="top" className="min-h-dvh overflow-x-clip bg-white text-slate-900">
      {/* Decorative backdrop */}
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 -z-0 h-[880px] overflow-hidden [mask-image:linear-gradient(to_bottom,black_70%,transparent)]">
        <div className="absolute -left-40 -top-40 h-[520px] w-[520px] rounded-full bg-indigo-200/50 blur-3xl" />
        <div className="absolute -right-32 top-10 h-[460px] w-[460px] rounded-full bg-sky-200/50 blur-3xl" />
        <HeroBackdrop />
      </div>

      <div className="relative">
        <SiteNav name={AGENT.name} designation={AGENT.designation} />

        {/* ───────────── Hero ───────────── */}
        <section className="mx-auto grid max-w-6xl items-center gap-12 px-4 pb-16 pt-10 sm:px-6 md:pt-16 lg:grid-cols-[1.15fr_1fr] lg:pb-24">
          <div className="animate-slide-up">
            <span className="inline-flex items-center gap-2 rounded-full border border-indigo-100 bg-white/80 px-3 py-1 text-xs font-semibold text-indigo-700 shadow-sm backdrop-blur">
              <Sparkles className="h-3.5 w-3.5" /> {AGENT.designation} · {AGENT.city}
            </span>
            <h1 className="mt-5 text-4xl font-extrabold leading-[1.08] tracking-tight text-slate-900 sm:text-5xl lg:text-[3.5rem]">
              Securing families&apos; futures with{" "}
              <span className="bg-gradient-to-r from-indigo-600 via-violet-600 to-sky-500 bg-clip-text text-transparent">the right insurance</span>
            </h1>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-slate-600">
              I&apos;m <strong className="font-semibold text-slate-900">{AGENT.name}</strong>, helping families and businesses plan life,
              health and vehicle insurance for {AGENT.yearsExperience}+ years — with honest advice and service that continues long after
              the policy is issued.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
              <a
                href={`tel:+91${AGENT.phones[0]}`}
                className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-sky-500 px-6 font-semibold text-white shadow-lg shadow-indigo-500/25 transition-transform hover:-translate-y-0.5"
              >
                <Phone className="h-4 w-4" /> Call {formatPhone(AGENT.phones[0])}
              </a>
              <a
                href={WA}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-white px-6 font-semibold text-emerald-700 shadow-sm transition-colors hover:bg-emerald-50"
              >
                <MessageCircle className="h-4 w-4" /> WhatsApp
              </a>
              <Link
                href="/portal"
                className="inline-flex h-12 items-center justify-center gap-2 rounded-xl px-4 font-semibold text-slate-700 transition-colors hover:text-indigo-700"
              >
                View my policy <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
            <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-slate-600">
              {["LIC life insurance", "Aditya Birla health insurance", `${INSURERS.length} insurance companies`].map((t) => (
                <li key={t} className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-500" /> {t}
                </li>
              ))}
            </ul>
          </div>

          {/* Portrait with floating badges */}
          <div className="relative mx-auto w-full max-w-[340px] animate-slide-up sm:max-w-[400px] lg:max-w-[440px]" style={{ animationDelay: "80ms" }}>
            <div aria-hidden className="absolute -inset-6 -z-10 rounded-[2.75rem] bg-gradient-to-br from-indigo-300/60 via-violet-200/50 to-sky-300/60 blur-2xl" />
            <Parallax speed={0.06}>
            <div className="relative overflow-hidden rounded-[2rem] border-[6px] border-white bg-slate-100 shadow-[0_40px_90px_-30px_rgb(30_27_75/0.5)]">
              <Image
                src="/jayesh-sharma.jpg"
                alt={`${AGENT.name}, ${AGENT.designation}`}
                width={880}
                height={1100}
                priority
                sizes="(max-width: 640px) 340px, (max-width: 1024px) 400px, 440px"
                className="h-auto w-full object-cover"
              />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/85 via-slate-950/40 to-transparent px-5 pb-5 pt-20">
                <p className="text-xl font-bold tracking-tight text-white">{AGENT.name}</p>
                <p className="text-sm text-indigo-100">
                  {AGENT.designation} · {AGENT.city.split(",")[0]}
                </p>
              </div>
            </div>
            </Parallax>

            {/* Badges sit beside the head (top-left) and over the jacket (lower right) so the face stays clear. */}
            <div className="animate-float absolute -left-4 top-5 flex items-center gap-2.5 rounded-2xl border border-white bg-white/95 px-3 py-2.5 shadow-[0_18px_40px_-18px_rgb(30_27_75/0.45)] backdrop-blur sm:-left-12 sm:top-8 sm:gap-3 sm:px-3.5 sm:py-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 sm:h-10 sm:w-10">
                <Clock className="h-5 w-5" />
              </span>
              <span className="leading-tight">
                <span className="block text-base font-extrabold text-slate-900 sm:text-lg">{AGENT.yearsExperience}+ years</span>
                <span className="block text-xs text-slate-500">Experience</span>
              </span>
            </div>

            <div style={{ animationDelay: "1.2s" }} className="animate-float absolute -right-4 bottom-[24%] flex items-center gap-2.5 rounded-2xl border border-white bg-white/95 px-3 py-2.5 shadow-[0_18px_40px_-18px_rgb(30_27_75/0.45)] backdrop-blur sm:-right-12 sm:bottom-[26%] sm:gap-3 sm:px-3.5 sm:py-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-50 text-sky-600 sm:h-10 sm:w-10">
                <Users className="h-5 w-5" />
              </span>
              <span className="leading-tight">
                <span className="block text-base font-extrabold text-slate-900 sm:text-lg">{fmt(AGENT.stats.lifeCustomers)}</span>
                <span className="block text-[11px] text-slate-500 sm:text-xs">Life insurance customers</span>
              </span>
            </div>

            <div className="absolute -bottom-5 left-1/2 flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full border border-white bg-white px-4 py-2 text-xs font-semibold text-slate-700 shadow-[0_18px_40px_-18px_rgb(30_27_75/0.45)]">
              <ShieldCheck className="h-4 w-4 text-emerald-500" /> LIC · Health · Vehicle insurance
            </div>
          </div>        </section>

        {/* ───────────── Insurer logos ───────────── */}
        <section aria-label="Insurance companies" className="mx-auto max-w-6xl px-4 pb-12 sm:px-6">
          <p className="mb-5 text-center text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">
            Policies from India&apos;s trusted insurers
          </p>
          <InsurerMarquee />
        </section>

        {/* ───────────── Stats band ───────────── */}
        <section className="border-y border-slate-100 bg-slate-50/60">
          <div className="mx-auto grid max-w-6xl grid-cols-2 gap-6 px-4 py-10 sm:px-6 md:grid-cols-4">
            {STATS.map((s) => (
              <div key={s.label} className="text-center">
                <p className="bg-gradient-to-br from-indigo-700 to-sky-500 bg-clip-text text-3xl font-extrabold tracking-tight text-transparent sm:text-4xl">
                  <CountUp to={s.value} suffix="+" />
                </p>
                <p className="mt-1 text-sm text-slate-600">{s.label}</p>
              </div>
            ))}
          </div>
        </section>

        {/* ───────────── Services ───────────── */}
        <section id="services" className="scroll-mt-20 py-20 sm:py-24">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <SectionHeading
              eyebrow="My insurance work"
              title="Complete protection under one advisor"
              text="From LIC life insurance to health and vehicle cover — planned, placed and serviced personally."
            />
            <div className="mt-12 grid gap-5 sm:grid-cols-2">
              {SERVICES.map((s, i) => (
                <Reveal key={s.title} delay={i * 90}>
                <article
                  className="group relative overflow-hidden rounded-3xl border border-slate-200/80 bg-white p-6 shadow-[0_1px_2px_rgb(15_23_42/0.04)] transition-[box-shadow,transform,border-color] duration-200 hover:-translate-y-1 hover:border-indigo-100 hover:shadow-[0_24px_48px_-24px_rgb(79_70_229/0.35)] sm:p-7"
                >
                  <span className={`flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br ${s.tint} text-white shadow-lg`}>
                    <s.icon className="h-6 w-6" />
                  </span>
                  <h3 className="mt-5 text-xl font-bold tracking-tight text-slate-900">{s.title}</h3>
                  <p className="mt-2 leading-relaxed text-slate-600">{s.text}</p>
                  <ul className="mt-5 grid gap-2">
                    {s.points.map((p) => (
                      <li key={p} className="flex items-center gap-2 text-sm font-medium text-slate-700">
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-indigo-500" /> {p}
                      </li>
                    ))}
                  </ul>
                </article>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* ───────────── Companies ───────────── */}
        <section id="insurers" className="scroll-mt-20 pb-20 sm:pb-24">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <SectionHeading
              eyebrow="Companies I work with"
              title="The right insurer for every need"
              text="Life insurance with LIC of India, health insurance with Aditya Birla, and vehicle & general insurance from multiple leading companies — so you can compare and choose."
            />
            <Reveal className="mt-10">
              <InsurerGrid />
            </Reveal>
          </div>
        </section>

        {/* ───────────── About ───────────── */}
        <section id="about" className="scroll-mt-20 bg-gradient-to-b from-indigo-50/60 to-white py-20 sm:py-24">
          <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-2">
            <div>
              <SectionHeading
                center={false}
                eyebrow="About me"
                title={`${AGENT.yearsExperience}+ years of trusted advice in ${AGENT.city.split(",")[0]}`}
              />
              <div className="mt-5 space-y-4 leading-relaxed text-slate-600">
                <p>
                  I started my journey as an insurance advisor with one belief: every family deserves protection they truly understand.
                  Since then I&apos;ve helped more than {fmt(AGENT.stats.lifeCustomers)} customers with LIC life insurance,{" "}
                  {fmt(AGENT.stats.mediclaimCustomers)} with mediclaim and {fmt(AGENT.stats.generalCustomers)} with general and vehicle
                  insurance.
                </p>
                <p>
                  I work with LIC of India for life insurance, Aditya Birla for health insurance, and companies such as Digit,
                  United India, Chola MS, Future Generali, National Insurance and Reliance Life — so every customer gets a plan that
                  truly fits.
                </p>
                <p>
                  My work doesn&apos;t end at the sale. I track every policy&apos;s premium dates, help with revivals, loans and nomination
                  changes, and personally follow up on maturity and claim settlements.
                </p>
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {[
                { icon: Users, title: "One advisor, every policy", text: "Life, health and vehicle insurance handled in one place." },
                { icon: Clock, title: "Timely reminders", text: "Premium due tracking for every policyholder." },
                { icon: ShieldCheck, title: "Claim support", text: "Guidance from documents to settlement." },
                { icon: Smartphone, title: "Online access", text: "Customers can view their policy details any time." },
              ].map((c) => (
                <div key={c.title} className="rounded-2xl border border-white bg-white p-5 shadow-[0_10px_30px_-18px_rgb(15_23_42/0.25)]">
                  <c.icon className="h-6 w-6 text-indigo-500" />
                  <p className="mt-3 font-semibold text-slate-900">{c.title}</p>
                  <p className="mt-1 text-sm text-slate-600">{c.text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ───────────── Why me ───────────── */}
        <section id="why" className="scroll-mt-20 py-20 sm:py-24">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <SectionHeading eyebrow="Why choose me" title="Service you can count on, year after year" />
            <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {WHY.map((w, i) => (
                <Reveal key={w.title} delay={(i % 3) * 90}>
                <div className="h-full rounded-2xl border border-slate-200/80 bg-white p-6 transition-colors hover:border-indigo-100 hover:bg-indigo-50/30">
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 ring-1 ring-indigo-100">
                    <w.icon className="h-5 w-5" />
                  </span>
                  <h3 className="mt-4 font-bold text-slate-900">{w.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{w.text}</p>
                </div>
                </Reveal>
              ))}
            </div>

            <div className="mt-16 grid gap-5 md:grid-cols-3">
              {STEPS.map((s, i) => (
                <Reveal key={s.n} delay={i * 110}>
                <div className="relative h-full rounded-2xl bg-slate-50 p-6">
                  <span className="text-4xl font-extrabold text-indigo-200">{s.n}</span>
                  <h3 className="mt-2 text-lg font-bold text-slate-900">{s.title}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-slate-600">{s.text}</p>
                </div>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* ───────────── Portal promo ───────────── */}
        <section className="px-4 sm:px-6">
          <div className="relative mx-auto max-w-6xl overflow-hidden rounded-[2rem] bg-gradient-to-br from-indigo-600 via-indigo-600 to-sky-500 px-6 py-12 text-white shadow-[0_30px_80px_-30px_rgb(79_70_229/0.6)] sm:px-12">
            <div aria-hidden className="absolute -right-20 -top-20 h-72 w-72 rounded-full bg-white/10 blur-2xl" />
            <div className="relative grid items-center gap-8 md:grid-cols-[1.4fr_1fr]">
              <div>
                <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">Already my customer? Check your policy online.</h2>
                <p className="mt-2 text-indigo-100">
                  See your premium, F.U.P., next due date and maturity — just enter your policy number and date of birth.
                </p>
              </div>
              <div className="flex flex-col gap-3 sm:flex-row md:justify-end">
                <Link
                  href="/portal"
                  className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-white px-6 font-semibold text-indigo-700 shadow-lg transition-transform hover:-translate-y-0.5"
                >
                  <UserRound className="h-4 w-4" /> Customer login
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* ───────────── Contact ───────────── */}
        <section id="contact" className="scroll-mt-20 py-20 sm:py-24">
          <div className="mx-auto grid max-w-6xl gap-10 px-4 sm:px-6 lg:grid-cols-[1fr_1.15fr]">
            <div>
              <SectionHeading center={false} eyebrow="Contact" title="Let's plan your protection" text="Call, WhatsApp or email — I usually reply the same day." />
              <div className="mt-8 flex items-center gap-4 rounded-2xl bg-gradient-to-r from-indigo-50 to-sky-50 p-4">
                <Image
                  src="/jayesh-sharma-avatar.jpg"
                  alt={AGENT.name}
                  width={64}
                  height={64}
                  className="h-16 w-16 shrink-0 rounded-full object-cover ring-4 ring-white"
                />
                <div className="min-w-0">
                  <p className="font-bold text-slate-900">{AGENT.name}</p>
                  <p className="text-sm text-slate-600">{AGENT.designation}</p>
                  <p className="mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                    <MapPin className="h-3.5 w-3.5" /> {AGENT.city}
                  </p>
                </div>
              </div>
              <div className="mt-4 grid gap-3">
                {AGENT.phones.map((p) => (
                  <a key={p} href={`tel:+91${p}`} className="flex items-center gap-4 rounded-2xl border border-slate-200/80 bg-white p-4 transition-colors hover:border-indigo-200">
                    <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                      <Phone className="h-5 w-5" />
                    </span>
                    <span>
                      <span className="block text-xs text-slate-500">Call</span>
                      <span className="block font-semibold text-slate-900">{formatPhone(p)}</span>
                    </span>
                  </a>
                ))}
                <a href={WA} target="_blank" rel="noopener noreferrer" className="flex items-center gap-4 rounded-2xl border border-slate-200/80 bg-white p-4 transition-colors hover:border-emerald-200">
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                    <MessageCircle className="h-5 w-5" />
                  </span>
                  <span>
                    <span className="block text-xs text-slate-500">WhatsApp</span>
                    <span className="block font-semibold text-slate-900">{formatPhone(AGENT.phones[0])}</span>
                  </span>
                </a>
                <a href={`mailto:${AGENT.email}`} className="flex items-center gap-4 rounded-2xl border border-slate-200/80 bg-white p-4 transition-colors hover:border-indigo-200">
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
                    <Mail className="h-5 w-5" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-xs text-slate-500">Email</span>
                    <span className="block break-all font-semibold text-slate-900">{AGENT.email}</span>
                  </span>
                </a>
                <div className="flex items-center gap-4 rounded-2xl border border-slate-200/80 bg-white p-4">
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-violet-50 text-violet-600">
                    <MapPin className="h-5 w-5" />
                  </span>
                  <span>
                    <span className="block text-xs text-slate-500">Location</span>
                    <span className="block font-semibold text-slate-900">{AGENT.city}</span>
                  </span>
                </div>
              </div>
            </div>
            <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-[0_30px_80px_-40px_rgb(30_27_75/0.35)] sm:p-8">
              <h3 className="text-xl font-bold text-slate-900">Request a call back</h3>
              <p className="mt-1 text-sm text-slate-500">Share a few details and I&apos;ll get in touch.</p>
              <div className="mt-6">
                <CallbackForm phone={AGENT.phones[0]} />
              </div>
            </div>
          </div>
        </section>

        {/* ───────────── Footer ───────────── */}
        <footer className="relative mt-4 overflow-hidden bg-[#0b0a24] text-slate-300">
          <div aria-hidden className="pointer-events-none absolute -left-40 -top-40 h-96 w-96 rounded-full bg-indigo-600/25 blur-3xl" />
          <div aria-hidden className="pointer-events-none absolute -bottom-40 -right-32 h-96 w-96 rounded-full bg-sky-500/15 blur-3xl" />

          {/* CTA band */}
          <div className="relative mx-auto max-w-6xl px-4 pt-14 sm:px-6">
            <div className="flex flex-col gap-6 rounded-3xl border border-white/10 bg-white/[0.04] p-6 backdrop-blur sm:p-8 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex items-center gap-4">
                <Image
                  src="/jayesh-sharma-avatar.jpg"
                  alt={AGENT.name}
                  width={56}
                  height={56}
                  className="h-14 w-14 shrink-0 rounded-full object-cover ring-2 ring-indigo-400/50"
                />
                <div>
                  <p className="text-xl font-bold tracking-tight text-white sm:text-2xl">Ready to secure your family&apos;s future?</p>
                  <p className="mt-1 text-sm text-slate-400">Life · Health · Vehicle insurance · Policy servicing & claims</p>
                </div>
              </div>
              <div className="flex flex-col gap-3 sm:flex-row">
                <a
                  href={`tel:+91${AGENT.phones[0]}`}
                  className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-500 to-sky-500 px-6 font-semibold text-white shadow-lg shadow-indigo-900/40 transition-transform hover:-translate-y-0.5"
                >
                  <Phone className="h-4 w-4" /> Call now
                </a>
                <a
                  href={WA}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-6 font-semibold text-white transition-colors hover:bg-white/10"
                >
                  <MessageCircle className="h-4 w-4 text-emerald-400" /> WhatsApp
                </a>
              </div>
            </div>
          </div>

          {/* Columns */}
          <div className="relative mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:grid-cols-2 sm:px-6 lg:grid-cols-[1.4fr_1fr_1fr_1.3fr]">
            <div>
              <Logo tone="dark" />
              <p className="mt-4 max-w-xs text-sm leading-relaxed text-slate-400">
                Helping families and businesses in {AGENT.city} choose, keep and claim the right life, health and vehicle insurance
                — for {AGENT.yearsExperience}+ years.
              </p>
              <div className="mt-5 flex gap-2">
                <a href={`tel:+91${AGENT.phones[0]}`} aria-label="Call" className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-white/5 transition-colors hover:bg-indigo-500/30">
                  <Phone className="h-4 w-4" />
                </a>
                <a href={WA} target="_blank" rel="noopener noreferrer" aria-label="WhatsApp" className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-white/5 transition-colors hover:bg-emerald-500/30">
                  <MessageCircle className="h-4 w-4" />
                </a>
                <a href={`mailto:${AGENT.email}`} aria-label="Email" className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-white/5 transition-colors hover:bg-sky-500/30">
                  <Mail className="h-4 w-4" />
                </a>
              </div>
            </div>

            <div>
              <p className="text-sm font-semibold uppercase tracking-wider text-white">Insurance</p>
              <ul className="mt-4 grid gap-2.5 text-sm">
                {["LIC life insurance", "Health & mediclaim", "Vehicle insurance", "Policy servicing & claims"].map((t) => (
                  <li key={t}>
                    <a href="#services" className="transition-colors hover:text-white">
                      {t}
                    </a>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <p className="text-sm font-semibold uppercase tracking-wider text-white">Quick links</p>
              <ul className="mt-4 grid gap-2.5 text-sm">
                <li><a href="#about" className="transition-colors hover:text-white">About</a></li>
                <li><a href="#why" className="transition-colors hover:text-white">Why choose me</a></li>
                <li><a href="#contact" className="transition-colors hover:text-white">Contact</a></li>
                <li><Link href="/portal" className="transition-colors hover:text-white">Customer login</Link></li>
                <li><Link href="/login" className="transition-colors hover:text-white">Agent login</Link></li>
              </ul>
            </div>

            <div>
              <p className="text-sm font-semibold uppercase tracking-wider text-white">Get in touch</p>
              <ul className="mt-4 grid gap-3 text-sm">
                {AGENT.phones.map((p) => (
                  <li key={p}>
                    <a href={`tel:+91${p}`} className="flex items-center gap-2.5 transition-colors hover:text-white">
                      <Phone className="h-4 w-4 text-indigo-300" /> {formatPhone(p)}
                    </a>
                  </li>
                ))}
                <li>
                  <a href={`mailto:${AGENT.email}`} className="flex items-center gap-2.5 break-all transition-colors hover:text-white">
                    <Mail className="h-4 w-4 shrink-0 text-indigo-300" /> {AGENT.email}
                  </a>
                </li>
                <li className="flex items-center gap-2.5">
                  <MapPin className="h-4 w-4 text-indigo-300" /> {AGENT.city}
                </li>
              </ul>
            </div>
          </div>

          {/* Bottom bar */}
          <div className="relative border-t border-white/10">
            <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-6 text-xs text-slate-500 sm:px-6 md:flex-row md:items-start md:justify-between">
              <p>© {new Date().getFullYear()} {AGENT.name}. All rights reserved.</p>
              <p className="max-w-2xl leading-relaxed md:text-right">
                Insurance is the subject matter of solicitation. {AGENT.name} is an independent insurance advisor; this is not an official
                website of any insurance company. Company names and logos are trademarks of their respective owners. Please read the sales
                brochure carefully before concluding a sale.
              </p>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
}
