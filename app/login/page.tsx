import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, BellRing, FileSpreadsheet, ShieldCheck, Users } from "lucide-react";
import { LogoMark } from "@/components/site/logo";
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
    <div className="bg-soft-mesh relative min-h-dvh lg:grid lg:grid-cols-[1.1fr_1fr]">
      <Link
        href="/"
        className="absolute left-4 top-4 z-20 inline-flex h-10 items-center gap-2 rounded-xl border border-white/30 bg-white/15 px-3.5 text-sm font-semibold text-white shadow-sm backdrop-blur transition-colors hover:bg-white/25 sm:left-6 sm:top-6 lg:border-slate-200 lg:bg-white/90 lg:text-slate-700 lg:hover:border-indigo-200 lg:hover:bg-white lg:hover:text-indigo-700"
      >
        <ArrowLeft className="h-4 w-4" /> Back to home
      </Link>

      {/* Showcase panel (laptops and up) */}
      <aside className="relative hidden overflow-hidden bg-gradient-to-br from-indigo-50 via-white to-sky-50 lg:flex lg:flex-col lg:justify-center lg:px-12 xl:px-20">
        <div aria-hidden className="pointer-events-none absolute -left-24 top-10 h-72 w-72 rounded-full bg-indigo-200/40 blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute -right-10 bottom-0 h-72 w-72 rounded-full bg-sky-200/50 blur-3xl" />
        <div className="relative mx-auto w-full max-w-xl">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-semibold text-indigo-700 shadow-sm ring-1 ring-indigo-100">
            <ShieldCheck className="h-3.5 w-3.5" /> Secure agent workspace
          </span>
          <h2 className="mt-4 text-[34px] font-bold leading-[1.15] tracking-tight text-slate-900">
            Your LIC practice,
            <span className="block bg-gradient-to-r from-indigo-600 to-sky-500 bg-clip-text text-transparent">organised in one place.</span>
          </h2>
          <Image
            src="/illustrations/secure-login.webp"
            alt=""
            width={891}
            height={700}
            priority
            sizes="560px"
            className="mt-6 h-auto w-full max-w-[500px] rounded-[28px] bg-white p-3 shadow-[0_24px_60px_-24px_rgb(79_70_229/0.35)] ring-1 ring-slate-100"
          />
          <ul className="mt-4 space-y-3">
            {POINTS.map((p) => (
              <li key={p.text} className="flex items-center gap-3 text-[15px] text-slate-700">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-indigo-600 shadow-sm ring-1 ring-indigo-100">
                  <p.icon className="h-[18px] w-[18px]" />
                </span>
                {p.text}
              </li>
            ))}
          </ul>
        </div>
      </aside>

      {/* Sign-in */}
      <main className="flex min-h-dvh flex-col lg:min-h-0 lg:items-center lg:justify-center lg:px-4 lg:py-16">
        {/* Phone/tablet hero: gradient header; the form card overlaps its bottom edge */}
        <section className="relative overflow-hidden rounded-b-[2rem] bg-gradient-to-br from-indigo-600 via-indigo-500 to-sky-500 px-5 pb-20 pt-20 text-white lg:hidden">
          <div aria-hidden className="pointer-events-none absolute -right-12 -top-10 h-48 w-48 rounded-full bg-white/15 blur-2xl" />
          <div aria-hidden className="pointer-events-none absolute -bottom-20 left-1/4 h-44 w-44 rounded-full bg-sky-300/30 blur-2xl" />
          <div className="relative mx-auto flex max-w-sm items-center gap-4">
            <div className="min-w-0 flex-1">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-semibold ring-1 ring-white/25">
                <ShieldCheck className="h-3.5 w-3.5" /> Agent workspace
              </span>
              <h1 className="mt-3 text-[28px] font-bold leading-tight tracking-tight">Welcome back</h1>
              <p className="mt-1.5 text-[13px] leading-relaxed text-indigo-100">Sign in to manage customers, policies and reminders.</p>
            </div>
            <div className="w-[124px] shrink-0 -rotate-[3deg] rounded-2xl bg-white p-1.5 shadow-[0_18px_40px_-12px_rgb(15_23_42/0.45)]">
              <Image src="/illustrations/secure-login.webp" alt="" width={891} height={700} priority sizes="130px" className="h-auto w-full rounded-xl" />
            </div>
          </div>
        </section>

        <div className="relative z-10 mx-auto -mt-12 w-full max-w-sm flex-1 animate-slide-up px-4 pb-10 lg:mt-0 lg:flex-none lg:px-0 lg:pb-0">
          <div className="mb-6 hidden flex-col items-center text-center lg:flex">
            <LogoMark className="mb-4 h-14 w-14 drop-shadow-[0_10px_20px_rgb(79_70_229/0.3)]" />
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">Welcome back</h1>
            <p className="mt-1 text-sm text-slate-500">Sign in to Policy Desk to manage customers and policies</p>
          </div>

          <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-[0_24px_60px_-24px_rgb(15_23_42/0.35)] lg:rounded-2xl lg:shadow-[0_20px_50px_-20px_rgb(15_23_42/0.18)]">
            <LoginForm next={sp.next} initialError={sp.error === "not_admin" ? "This account does not have agent access." : undefined} />
          </div>

          <ul className="mt-5 grid gap-2 lg:hidden">
            {POINTS.map((p) => (
              <li key={p.text} className="flex items-center gap-3 rounded-2xl bg-white/80 px-3 py-2.5 text-[13px] text-slate-600 ring-1 ring-slate-200/70">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-50 to-sky-50 text-indigo-600 ring-1 ring-indigo-100">
                  <p.icon className="h-4 w-4" />
                </span>
                {p.text}
              </li>
            ))}
          </ul>

          <p className="mt-6 text-center text-sm text-slate-500">
            Policyholder?{" "}
            <Link href="/portal" className="font-medium text-indigo-600 hover:text-indigo-700">
              Open the policy portal
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
