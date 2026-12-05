import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, BellRing, FileSpreadsheet, ShieldCheck, Users } from "lucide-react";
import { LogoMark } from "@/components/site/logo";
import { AGENT } from "@/lib/agent-profile";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Agent sign in" };

const POINTS = [
  { icon: FileSpreadsheet, text: "Import due lists & commission bills — F.U.P. updates itself" },
  { icon: BellRing, text: "WhatsApp premium reminders and birthday wishes" },
  { icon: Users, text: "Every customer, policy and premium in one place" },
];

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const sp = await searchParams;

  return (
    <div className="theme-site page-enter min-h-dvh bg-paper text-stone-800 lg:grid lg:grid-cols-[1fr_1.05fr]">
      {/* Brand panel: full height on laptops, a header band on phones */}
      <aside className="relative overflow-hidden bg-brand-900 px-5 pb-24 pt-6 text-white sm:px-8 lg:flex lg:flex-col lg:px-14 lg:pb-12 lg:pt-10 xl:px-20">
        <div aria-hidden className="absolute -right-28 -top-28 h-80 w-80 rounded-full border-[32px] border-white/[0.05]" />
        <div aria-hidden className="absolute -bottom-40 -left-24 hidden h-96 w-96 rounded-full border-[26px] border-marigold-300/10 lg:block" />

        <div className="relative flex items-center justify-between gap-3">
          <Link href="/" className="flex min-w-0 items-center gap-2.5" aria-label="Back to home page">
            <LogoMark color="#1f5a4e" />
            <span className="min-w-0 leading-tight">
              <span className="block truncate text-[15px] font-semibold">{AGENT.name}</span>
              <span className="block truncate text-[11px] text-brand-200/70">Policy Desk</span>
            </span>
          </Link>
          <Link
            href="/"
            className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full border border-white/15 px-3.5 text-sm font-medium text-white/90 transition-colors hover:bg-white/10"
          >
            <ArrowLeft className="h-4 w-4" /> Home
          </Link>
        </div>

        <div className="stagger relative mt-10 lg:my-auto lg:max-w-lg">
          <p className="flex w-fit items-center gap-2 text-sm font-medium text-marigold-300">
            <ShieldCheck className="h-4 w-4" /> Secure agent workspace
          </p>
          <h1 className="mt-3 font-display text-[2.1rem] font-medium leading-[1.1] tracking-[-0.02em] sm:text-4xl lg:text-[3.1rem]">
            Your LIC practice, <span className="italic text-marigold-300">organised</span> in one place.
          </h1>
          <ul className="stagger mt-10 hidden space-y-5 lg:block">
            {POINTS.map((p) => (
              <li key={p.text} className="flex items-center gap-4 text-[15px] text-brand-100/85">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/[0.07] text-marigold-300 ring-1 ring-white/10">
                  <p.icon className="h-5 w-5" />
                </span>
                {p.text}
              </li>
            ))}
          </ul>
        </div>

        <p className="relative mt-10 hidden text-xs text-brand-100/45 lg:block">Only for {AGENT.name}&apos;s office. Customers use the policy portal.</p>
      </aside>

      {/* Sign-in */}
      <main className="relative z-10 -mt-14 px-4 pb-12 lg:mt-0 lg:flex lg:items-center lg:justify-center lg:px-10 lg:py-16">
        <div className="stagger mx-auto w-full max-w-[400px]">
          <div className="rounded-3xl bg-white p-6 shadow-[0_30px_70px_-40px_rgb(17_59_51/0.55)] ring-1 ring-stone-200 sm:p-8 lg:shadow-[0_24px_60px_-44px_rgb(17_59_51/0.5)]">
            <h2 className="font-display text-[1.75rem] font-medium leading-tight text-stone-900">Welcome back</h2>
            <p className="mt-1 text-stone-600">Sign in to manage customers, policies and reminders.</p>
            <div className="mt-7">
              <LoginForm next={sp.next} initialError={sp.error === "not_admin" ? "This account does not have agent access." : undefined} />
            </div>
          </div>

          <ul className="mt-6 grid gap-3 lg:hidden">
            {POINTS.map((p) => (
              <li key={p.text} className="flex items-center gap-3 text-sm text-stone-600">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-700">
                  <p.icon className="h-4 w-4" />
                </span>
                {p.text}
              </li>
            ))}
          </ul>

          <div className="mt-8 rounded-2xl bg-marigold-50 px-5 py-4 text-center ring-1 ring-marigold-200">
            <p className="text-sm text-stone-700">Are you a policyholder?</p>
            <Link href="/portal" className="mt-1 inline-flex items-center gap-1 font-semibold text-brand-800 underline-offset-4 hover:underline">
              Open the policy portal →
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
