import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  BadgeCheck,
  BellRing,
  Car,
  Check,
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
import { CountUp, Reveal } from "@/components/site/motion";

export const metadata: Metadata = {
  title: { absolute: `${AGENT.name} — ${AGENT.designation} | LIC, Health & Vehicle Insurance, ${AGENT.city}` },
  description: `${AGENT.name}, ${AGENT.designation} in ${AGENT.city}. ${AGENT.yearsExperience}+ years helping families with LIC life insurance, Aditya Birla health insurance and vehicle & general insurance from leading insurers. ${AGENT.stats.lifeCustomers}+ life insurance customers.`,
  robots: { index: true, follow: true },
};

const fmt = (n: number) => `${n.toLocaleString("en-IN")}+`;
const WA = `https://wa.me/91${AGENT.phones[0]}?text=${encodeURIComponent("Hello Jayesh ji, I would like to know more about insurance plans.")}`;
const CITY = AGENT.city.split(",")[0];

const STATS = [
  { value: AGENT.yearsExperience, label: "Years of experience" },
  { value: AGENT.stats.lifeCustomers, label: "Life insurance customers" },
  { value: AGENT.stats.mediclaimCustomers, label: "Mediclaim customers" },
  { value: AGENT.stats.generalCustomers, label: "General insurance customers" },
];

const SERVICES = [
  {
    icon: Umbrella,
    title: "Life insurance — LIC",
    text: "LIC of India plans — term, endowment, money-back, child education and pension — plus Reliance Life, chosen around your family's goals.",
    points: ["Term & endowment plans", "Child & retirement planning", "Tax-saving guidance"],
  },
  {
    icon: HeartPulse,
    title: "Health insurance — Aditya Birla",
    text: "Individual, family floater and senior citizen cover, so a medical emergency never becomes a financial one.",
    points: ["Family floater plans", "Senior citizen cover", "Cashless claim assistance"],
  },
  {
    icon: Car,
    title: "Vehicle & general insurance",
    text: "Car, two-wheeler and commercial vehicle cover from Digit, United India, Chola MS, Future Generali, National Insurance and more.",
    points: ["Car & two-wheeler", "Commercial vehicles", "Renewals & claims"],
  },
  {
    icon: Wrench,
    title: "Policy servicing",
    text: "Everything after you buy: premium reminders, revival of lapsed policies, loans, nomination changes, maturity and claims.",
    points: ["Premium due reminders", "Revival & policy loans", "Maturity & claim support"],
  },
];

const WHY = [
  { icon: HandHeart, title: "Advice that fits you", text: "Plans are suggested after understanding your income, family and goals — not what's easiest to sell." },
  { icon: BellRing, title: "Never miss a premium", text: "Due dates are tracked for every policy, so you get a reminder before your policy can lapse." },
  { icon: FileSearch, title: "Claims, handled with you", text: "From documents to follow-ups, I stay with you through maturity and claim settlement." },
  { icon: Smartphone, title: "Your policy, online", text: "Check premium, F.U.P. and due dates any time on the customer portal with your policy number." },
  { icon: HomeIcon, title: "Doorstep service", text: `Meetings at your home or office in ${CITY}, and quick help on call or WhatsApp.` },
  { icon: BadgeCheck, title: "Transparent & honest", text: "Clear explanation of benefits, exclusions and costs before you sign anything." },
];

const STEPS = [
  { n: "1", title: "Talk", text: "A short call or meeting to understand your needs, family and budget." },
  { n: "2", title: "Plan", text: "A clear comparison of suitable plans, with benefits and costs explained." },
  { n: "3", title: "Protect & service", text: "Policy issued, then ongoing reminders, servicing and claim support." },
];

/** Hand-drawn marigold stroke under a word in a heading. */
function Underline() {
  return (
    <svg aria-hidden viewBox="0 0 300 14" preserveAspectRatio="none" className="absolute -bottom-1.5 left-0 h-3 w-full text-marigold-400 sm:-bottom-2">
      <path d="M3 9.5C60 4 160 2.5 297 7" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" />
    </svg>
  );
}

function SectionHeading({ eyebrow, title, text, center = true, dark = false }: { eyebrow: string; title: string; text?: string; center?: boolean; dark?: boolean }) {
  return (
    <Reveal className={center ? "mx-auto max-w-2xl text-center" : "max-w-2xl"}>
      <p className={`inline-flex items-center gap-2 text-sm font-medium ${dark ? "text-marigold-300" : "text-brand-700"}`}>
        <span className="h-1.5 w-1.5 rounded-full bg-marigold-400" />
        {eyebrow}
      </p>
      <h2 className={`mt-3 font-display text-[2rem] font-medium leading-[1.12] tracking-[-0.02em] sm:text-[2.6rem] ${dark ? "text-white" : "text-stone-900"}`}>{title}</h2>
      {text && <p className={`mt-4 text-base leading-relaxed sm:text-lg ${dark ? "text-brand-100/80" : "text-stone-600"}`}>{text}</p>}
    </Reveal>
  );
}

const btnPrimary =
  "inline-flex h-12 items-center justify-center gap-2 rounded-full bg-brand-800 px-6 font-medium text-white transition-colors hover:bg-brand-700 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-200";
const btnSecondary =
  "inline-flex h-12 items-center justify-center gap-2 rounded-full border border-stone-300 bg-white px-6 font-medium text-stone-900 transition-colors hover:border-brand-300 hover:text-brand-800 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-100";

export default function PortfolioPage() {
  return (
    <div id="top" className="theme-site page-enter min-h-dvh overflow-x-clip bg-paper text-stone-800 selection:bg-marigold-200">
      <SiteNav name={AGENT.name} designation={AGENT.designation} />

      {/* ───────────── Hero ───────────── */}
      <section className="mx-auto grid max-w-6xl items-center gap-14 px-4 pb-20 pt-8 sm:px-6 md:pt-14 lg:grid-cols-[1.12fr_1fr] lg:gap-10 lg:pb-28">
        <div className="stagger">
          <p className="inline-flex w-fit items-center gap-2 rounded-full bg-white px-3.5 py-1.5 text-sm font-medium text-stone-700 ring-1 ring-stone-200">
            <MapPin className="h-4 w-4 text-brand-600" /> {AGENT.designation} in {CITY}
          </p>
          <h1 className="mt-6 font-display text-[2.7rem] font-medium leading-[1.05] tracking-[-0.025em] text-stone-900 sm:text-6xl lg:text-[4.2rem]">
            Securing families&apos; futures with{" "}
            <span className="relative inline-block italic text-brand-700">
              the right insurance
              <Underline />
            </span>
          </h1>
          <p className="mt-7 max-w-xl text-lg leading-relaxed text-stone-600">
            I&apos;m <strong className="font-semibold text-stone-900">{AGENT.name}</strong>. For {AGENT.yearsExperience}+ years I&apos;ve helped families
            and businesses plan life, health and vehicle insurance — with honest advice and service that continues long after the policy is
            issued.
          </p>
          <div className="mt-9 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
            <a href={`tel:+91${AGENT.phones[0]}`} className={btnPrimary}>
              <Phone className="h-4 w-4" /> Call {formatPhone(AGENT.phones[0])}
            </a>
            <a href={WA} target="_blank" rel="noopener noreferrer" className={btnSecondary}>
              <MessageCircle className="h-4 w-4 text-emerald-600" /> WhatsApp
            </a>
            <Link href="/portal" className="group inline-flex h-12 items-center justify-center gap-1.5 px-3 font-medium text-brand-800 underline-offset-4 hover:underline">
              View my policy <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </Link>
          </div>
          <ul className="mt-10 grid gap-2.5 text-[15px] text-stone-600 sm:flex sm:flex-wrap sm:gap-x-6">
            {["LIC life insurance", "Aditya Birla health insurance", `${INSURERS.length} insurance companies`].map((t) => (
              <li key={t} className="flex items-center gap-2">
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-brand-100 text-brand-800">
                  <Check className="h-3 w-3" strokeWidth={3} />
                </span>
                {t}
              </li>
            ))}
          </ul>
        </div>

        {/* Portrait in an arch, like a jharokha window */}
        <div className="relative mx-auto w-full max-w-[330px] animate-slide-up sm:max-w-[380px] lg:max-w-[420px]" style={{ animationDelay: "80ms" }}>
          <div className="relative">
          <div aria-hidden className="absolute inset-0 translate-x-4 translate-y-4 rounded-t-[999px] rounded-b-[28px] bg-marigold-200 sm:translate-x-5 sm:translate-y-5" />
          <div className="relative overflow-hidden rounded-t-[999px] rounded-b-[28px] bg-brand-800 ring-1 ring-brand-900/10">
            <Image
              src="/jayesh-sharma.jpg"
              alt={`${AGENT.name}, ${AGENT.designation}`}
              width={880}
              height={1100}
              priority
              sizes="(max-width: 640px) 330px, (max-width: 1024px) 380px, 420px"
              className="h-auto w-full object-cover"
            />
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-brand-950/90 via-brand-950/45 to-transparent px-6 pb-6 pt-24">
              <p className="font-display text-2xl font-medium text-white">{AGENT.name}</p>
              <p className="text-sm text-brand-100/85">
                {AGENT.designation} · {CITY}
              </p>
            </div>
          </div>

          </div>

          {/* Phones: a row under the photo. Larger screens: pinned to the photo's edges, clear of the face. */}
          <div className="relative mt-9 grid grid-cols-2 gap-3 sm:contents">
            <div className="flex items-center gap-3 rounded-2xl bg-white px-3 py-3 shadow-[0_18px_40px_-20px_rgb(17_59_51/0.5)] ring-1 ring-stone-200 sm:absolute sm:-left-10 sm:bottom-[30%] sm:px-3.5">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-marigold-100 text-marigold-700">
                <Clock className="h-5 w-5" />
              </span>
              <span className="min-w-0 leading-tight">
                <span className="block font-display text-xl font-medium text-stone-900">{AGENT.yearsExperience}+ years</span>
                <span className="block text-xs text-stone-500">of experience</span>
              </span>
            </div>
            <div className="flex items-center gap-3 rounded-2xl bg-white px-3 py-3 shadow-[0_18px_40px_-20px_rgb(17_59_51/0.5)] ring-1 ring-stone-200 sm:absolute sm:-right-10 sm:bottom-[12%] sm:px-3.5">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-100 text-brand-800">
                <Users className="h-5 w-5" />
              </span>
              <span className="min-w-0 leading-tight">
                <span className="block font-display text-xl font-medium text-stone-900">{fmt(AGENT.stats.lifeCustomers)}</span>
                <span className="block text-xs text-stone-500">life insurance families</span>
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* ───────────── Insurer logos ───────────── */}
      <section aria-label="Insurance companies" className="border-y border-stone-200 bg-white py-8">
        <p className="mb-5 text-center text-sm text-stone-500">Policies from India&apos;s trusted insurers</p>
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <InsurerMarquee />
        </div>
      </section>

      {/* ───────────── Services ───────────── */}
      <section id="services" className="scroll-mt-20 py-20 sm:py-28">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <SectionHeading
            eyebrow="What I do"
            title="Complete protection under one advisor"
            text="From LIC life insurance to health and vehicle cover — planned, placed and serviced personally."
          />
          <div className="mt-14 grid gap-5 sm:grid-cols-2">
            {SERVICES.map((s, i) => (
              <Reveal key={s.title} delay={i * 80} className="h-full">
                <article className="group h-full rounded-3xl border border-stone-200 bg-white p-7 transition-[border-color,box-shadow] duration-200 hover:border-brand-200 hover:shadow-[0_24px_50px_-34px_rgb(17_59_51/0.45)] sm:p-8">
                  <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-700 transition-colors group-hover:bg-brand-800 group-hover:text-white">
                    <s.icon className="h-6 w-6" />
                  </span>
                  <h3 className="mt-6 font-display text-2xl font-medium text-stone-900">{s.title}</h3>
                  <p className="mt-2 leading-relaxed text-stone-600">{s.text}</p>
                  <ul className="mt-5 flex flex-wrap gap-2">
                    {s.points.map((p) => (
                      <li key={p} className="rounded-full bg-paper px-3 py-1 text-sm text-stone-700 ring-1 ring-stone-200">
                        {p}
                      </li>
                    ))}
                  </ul>
                </article>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ───────────── Stats ───────────── */}
      <section className="bg-brand-900 text-white">
        <div className="mx-auto grid max-w-6xl grid-cols-2 gap-y-10 px-4 py-14 sm:px-6 md:grid-cols-4 md:py-16">
          {STATS.map((s, i) => (
            <Reveal key={s.label} delay={i * 90} className="px-2 text-center md:border-l md:border-white/10 md:px-6 md:text-left md:first:border-l-0">
              <p className="tabular font-display text-4xl font-medium text-marigold-300 sm:text-5xl">
                <CountUp to={s.value} suffix="+" />
              </p>
              <p className="mt-2 text-sm text-brand-100/80">{s.label}</p>
            </Reveal>
          ))}
        </div>
      </section>

      {/* ───────────── Companies ───────────── */}
      <section id="insurers" className="scroll-mt-20 py-20 sm:py-28">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <SectionHeading
            eyebrow="Companies I work with"
            title="The right insurer for every need"
            text="Life insurance with LIC of India, health insurance with Aditya Birla, and vehicle & general insurance from several leading companies — so you can compare and choose."
          />
          <Reveal className="mt-12">
            <InsurerGrid />
          </Reveal>
        </div>
      </section>

      {/* ───────────── About ───────────── */}
      <section id="about" className="scroll-mt-20 bg-[#f2ece2] py-20 sm:py-28">
        <div className="mx-auto grid max-w-6xl items-start gap-12 px-4 sm:px-6 lg:grid-cols-[1.1fr_1fr] lg:gap-16">
          <div>
            <SectionHeading center={false} eyebrow="About me" title={`${AGENT.yearsExperience}+ years of trusted advice in ${CITY}`} />
            <Reveal className="mt-6 space-y-4 text-[17px] leading-relaxed text-stone-700">
              <p>
                I started as an insurance advisor with one belief: every family deserves protection they truly understand. Since then I&apos;ve
                helped more than {fmt(AGENT.stats.lifeCustomers)} customers with LIC life insurance, {fmt(AGENT.stats.mediclaimCustomers)} with
                mediclaim and {fmt(AGENT.stats.generalCustomers)} with general and vehicle insurance.
              </p>
              <p>
                I work with LIC of India for life insurance, Aditya Birla for health insurance, and companies such as Digit, United India,
                Chola MS, Future Generali, National Insurance and Reliance Life — so every customer gets a plan that truly fits.
              </p>
            </Reveal>
            <Reveal delay={120}>
            <blockquote className="mt-8 border-l-4 border-marigold-400 pl-5 font-display text-xl italic leading-snug text-brand-800 sm:text-2xl">
              My work doesn&apos;t end at the sale. I track every premium date and stay with you through revivals, loans, maturity and claims.
            </blockquote>
            </Reveal>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {[
              { icon: Users, title: "One advisor, every policy", text: "Life, health and vehicle insurance handled in one place." },
              { icon: Clock, title: "Timely reminders", text: "Premium due tracking for every policyholder." },
              { icon: ShieldCheck, title: "Claim support", text: "Guidance from documents to settlement." },
              { icon: Smartphone, title: "Online access", text: "Customers can view their policy details any time." },
            ].map((c, i) => (
              <Reveal key={c.title} delay={i * 80} className="rounded-2xl bg-white p-6 ring-1 ring-stone-200">
                <c.icon className="h-6 w-6 text-brand-700" />
                <p className="mt-4 font-semibold text-stone-900">{c.title}</p>
                <p className="mt-1 text-[15px] leading-relaxed text-stone-600">{c.text}</p>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ───────────── Why me ───────────── */}
      <section id="why" className="scroll-mt-20 py-20 sm:py-28">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <SectionHeading eyebrow="Why families choose me" title="Service you can count on, year after year" />
          <div className="mt-14 grid gap-x-10 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
            {WHY.map((w, i) => (
              <Reveal key={w.title} delay={(i % 3) * 80}>
                <div className="flex gap-4">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-marigold-100 text-marigold-700">
                    <w.icon className="h-5 w-5" />
                  </span>
                  <div>
                    <h3 className="text-lg font-semibold text-stone-900">{w.title}</h3>
                    <p className="mt-1 leading-relaxed text-stone-600">{w.text}</p>
                  </div>
                </div>
              </Reveal>
            ))}
          </div>

          <Reveal className="mt-20 rounded-3xl border border-stone-200 bg-white p-6 sm:p-10">
            <p className="text-center font-display text-2xl font-medium text-stone-900 sm:text-3xl">How we work together</p>
            <ol className="mt-10 grid gap-8 md:grid-cols-3 md:gap-6">
              {STEPS.map((s, i) => (
                <Reveal key={s.n} delay={i * 100}>
                  <li className="relative text-center md:px-4">
                    <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-brand-800 font-display text-2xl font-medium text-marigold-300">{s.n}</span>
                    {i < STEPS.length - 1 && <span aria-hidden className="absolute left-[calc(50%+2.25rem)] right-[calc(-50%+2.25rem)] top-7 hidden border-t-2 border-dashed border-stone-300 md:block" />}
                    <h3 className="mt-4 text-lg font-semibold text-stone-900">{s.title}</h3>
                    <p className="mx-auto mt-1 max-w-xs leading-relaxed text-stone-600">{s.text}</p>
                  </li>
                </Reveal>
              ))}
            </ol>
          </Reveal>
        </div>
      </section>

      {/* ───────────── Portal promo ───────────── */}
      <section className="px-4 sm:px-6">
        <Reveal className="relative mx-auto max-w-6xl overflow-hidden rounded-3xl bg-brand-800 px-6 py-12 text-white sm:px-12 sm:py-14">
          <div aria-hidden className="absolute -right-24 -top-24 h-72 w-72 rounded-full border-[28px] border-white/[0.06]" />
          <div aria-hidden className="absolute -bottom-32 right-24 h-64 w-64 rounded-full border-[20px] border-marigold-300/10" />
          <div className="relative grid items-center gap-8 md:grid-cols-[1.5fr_1fr]">
            <div>
              <h2 className="font-display text-3xl font-medium leading-tight sm:text-4xl">Already my customer? Check your policy online.</h2>
              <p className="mt-3 max-w-xl text-brand-100/85">
                See your premium, F.U.P., next due date and maturity — just enter your policy number and date of birth.
              </p>
            </div>
            <div className="md:justify-self-end">
              <Link
                href="/portal"
                className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-marigold-300 px-7 font-semibold text-brand-950 transition-colors hover:bg-marigold-200 sm:w-auto"
              >
                <UserRound className="h-4 w-4" /> Customer login
              </Link>
            </div>
          </div>
        </Reveal>
      </section>

      {/* ───────────── Contact ───────────── */}
      <section id="contact" className="scroll-mt-20 py-20 sm:py-28">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 sm:px-6 lg:grid-cols-[1fr_1.15fr] lg:gap-14">
          <div>
            <SectionHeading center={false} eyebrow="Contact" title="Let's plan your protection" text="Call, WhatsApp or email — I usually reply the same day." />
            <div className="mt-8 flex items-center gap-4">
              <Image
                src="/jayesh-sharma-avatar.jpg"
                alt={AGENT.name}
                width={64}
                height={64}
                className="h-16 w-16 shrink-0 rounded-full object-cover ring-4 ring-white"
              />
              <div className="min-w-0">
                <p className="font-display text-xl font-medium text-stone-900">{AGENT.name}</p>
                <p className="text-stone-600">
                  {AGENT.designation} · {AGENT.city}
                </p>
              </div>
            </div>
            <Reveal delay={80}>
            <ul className="mt-6 divide-y divide-stone-200 overflow-hidden rounded-2xl bg-white ring-1 ring-stone-200">
              {[
                ...AGENT.phones.map((p) => ({ href: `tel:+91${p}`, icon: Phone, label: "Call", value: formatPhone(p), ext: false })),
                { href: WA, icon: MessageCircle, label: "WhatsApp", value: formatPhone(AGENT.phones[0]), ext: true },
                { href: `mailto:${AGENT.email}`, icon: Mail, label: "Email", value: AGENT.email, ext: false },
              ].map((c) => (
                <li key={`${c.label}-${c.value}`}>
                  <a
                    href={c.href}
                    {...(c.ext ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                    className="flex items-center gap-4 px-5 py-4 transition-colors hover:bg-brand-50/60"
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-700">
                      <c.icon className="h-5 w-5" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm text-stone-500">{c.label}</span>
                      <span className="block break-all font-semibold text-stone-900">{c.value}</span>
                    </span>
                    <ArrowRight className="ml-auto h-4 w-4 shrink-0 text-stone-400" />
                  </a>
                </li>
              ))}
            </ul>
            </Reveal>
          </div>
          <Reveal delay={120} className="rounded-3xl bg-white p-6 ring-1 ring-stone-200 sm:p-9">
            <h3 className="font-display text-2xl font-medium text-stone-900">Request a call back</h3>
            <p className="mt-1 text-stone-600">Share a few details and I&apos;ll get in touch.</p>
            <div className="mt-6">
              <CallbackForm phone={AGENT.phones[0]} />
            </div>
          </Reveal>
        </div>
      </section>

      {/* ───────────── Footer ───────────── */}
      <footer className="bg-brand-950 text-brand-100/70">
        <div className="mx-auto max-w-6xl px-4 pt-14 sm:px-6">
          <Reveal className="flex flex-col gap-6 border-b border-white/10 pb-12 lg:flex-row lg:items-center lg:justify-between">
            <p className="max-w-xl font-display text-3xl font-medium leading-tight text-white sm:text-4xl">Ready to secure your family&apos;s future?</p>
            <div className="flex flex-col gap-3 sm:flex-row">
              <a href={`tel:+91${AGENT.phones[0]}`} className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-marigold-300 px-6 font-semibold text-brand-950 transition-colors hover:bg-marigold-200">
                <Phone className="h-4 w-4" /> Call now
              </a>
              <a
                href={WA}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-12 items-center justify-center gap-2 rounded-full border border-white/20 px-6 font-medium text-white transition-colors hover:bg-white/10"
              >
                <MessageCircle className="h-4 w-4 text-emerald-400" /> WhatsApp
              </a>
            </div>
          </Reveal>
        </div>

        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:grid-cols-2 sm:px-6 lg:grid-cols-[1.4fr_1fr_1fr_1.3fr]">
          <div>
            <Logo tone="dark" markColor="#1f5a4e" />
            <p className="mt-4 max-w-xs text-sm leading-relaxed">
              Helping families and businesses in {AGENT.city} choose, keep and claim the right life, health and vehicle insurance — for{" "}
              {AGENT.yearsExperience}+ years.
            </p>
          </div>
          <div>
            <p className="text-sm font-semibold text-white">Insurance</p>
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
            <p className="text-sm font-semibold text-white">Quick links</p>
            <ul className="mt-4 grid gap-2.5 text-sm">
              <li><a href="#about" className="transition-colors hover:text-white">About</a></li>
              <li><a href="#why" className="transition-colors hover:text-white">Why choose me</a></li>
              <li><a href="#contact" className="transition-colors hover:text-white">Contact</a></li>
              <li><Link href="/portal" className="transition-colors hover:text-white">Customer login</Link></li>
              <li><Link href="/login" className="transition-colors hover:text-white">Agent login</Link></li>
            </ul>
          </div>
          <div>
            <p className="text-sm font-semibold text-white">Get in touch</p>
            <ul className="mt-4 grid gap-3 text-sm">
              {AGENT.phones.map((p) => (
                <li key={p}>
                  <a href={`tel:+91${p}`} className="flex items-center gap-2.5 transition-colors hover:text-white">
                    <Phone className="h-4 w-4 text-brand-300" /> {formatPhone(p)}
                  </a>
                </li>
              ))}
              <li>
                <a href={`mailto:${AGENT.email}`} className="flex items-center gap-2.5 break-all transition-colors hover:text-white">
                  <Mail className="h-4 w-4 shrink-0 text-brand-300" /> {AGENT.email}
                </a>
              </li>
              <li className="flex items-center gap-2.5">
                <MapPin className="h-4 w-4 text-brand-300" /> {AGENT.city}
              </li>
            </ul>
          </div>
        </div>

        <div className="border-t border-white/10">
          <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-6 text-xs text-brand-100/50 sm:px-6 md:flex-row md:items-start md:justify-between">
            <p>
              © {new Date().getFullYear()} {AGENT.name}. All rights reserved.
            </p>
            <p className="max-w-2xl leading-relaxed md:text-right">
              Insurance is the subject matter of solicitation. {AGENT.name} is an independent insurance advisor; this is not an official website of
              any insurance company. Company names and logos are trademarks of their respective owners. Please read the sales brochure carefully
              before concluding a sale.
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
