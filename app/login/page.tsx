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
        className="absolute left-4 top-4 z-20 inline-flex h-9 items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3.5 text-sm font-medium text-white backdrop-blur transition-colors hover:bg-white/20 sm:left-6 sm:top-6 lg:border-neutral-200 lg:bg-white lg:text-neutral-700 lg:hover:border-neutral-300 lg:hover:text-neutral-950"
      >
        <ArrowLeft className="h-4 w-4" /> Back to home
      </Link>

      {/* Showcase panel (laptops and up) */}
      <aside className="relative hidden overflow-hidden border-r border-neutral-200 bg-white lg:flex lg:flex-col lg:justify-center lg:px-12 xl:px-20">
        <div aria-hidden className="bg-grid-fade pointer-events-none absolute inset-0" />
        <div className="relative mx-auto w-full max-w-xl">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-medium text-neutral-700 ring-1 ring-neutral-200">
            <ShieldCheck className="h-3.5 w-3.5" /> Secure agent workspace
          </span>
          <h2 className="mt-5 text-[40px] font-semibold leading-[1.05] tracking-[-0.04em] text-neutral-950">
            Your LIC practice,
            <span className="block text-neutral-400">organised in one place.</span>
          </h2>
          <Image
            src="/illustrations/secure-login.webp"
            alt=""
            width={891}
            height={700}
            priority
            sizes="560px"
            className="mt-8 h-auto w-full max-w-[480px] rounded-2xl border border-neutral-200 bg-white p-3 grayscale"
          />
          <ul className="mt-4 space-y-3">
            {POINTS.map((p) => (
              <li key={p.text} className="flex items-center gap-3 text-[15px] text-neutral-600">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-neutral-200 bg-white text-neutral-900">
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
        <section className="relative overflow-hidden rounded-b-2xl bg-neutral-950 px-5 pb-20 pt-20 text-white lg:hidden">
          <div className="relative mx-auto flex max-w-sm items-center gap-4">
            <div className="min-w-0 flex-1">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-medium ring-1 ring-white/15">
                <ShieldCheck className="h-3.5 w-3.5" /> Agent workspace
              </span>
              <h1 className="mt-3 text-[28px] font-semibold leading-tight tracking-tight">Welcome back</h1>
              <p className="mt-1.5 text-[13px] leading-relaxed text-neutral-400">Sign in to manage customers, policies and reminders.</p>
            </div>
            <div className="w-[124px] shrink-0 -rotate-[3deg] rounded-2xl bg-white p-1.5 shadow-[0_18px_40px_-12px_rgb(0_0_0/0.45)]">
              <Image src="/illustrations/secure-login.webp" alt="" width={891} height={700} priority sizes="130px" className="h-auto w-full rounded-xl" />
            </div>
          </div>
        </section>

        <div className="relative z-10 mx-auto -mt-12 w-full max-w-sm flex-1 animate-slide-up px-4 pb-10 lg:mt-0 lg:flex-none lg:px-0 lg:pb-0">
          <div className="mb-6 hidden flex-col items-center text-center lg:flex">
            <LogoMark className="mb-5 h-11 w-11" />
            <h1 className="text-2xl font-semibold tracking-[-0.03em] text-neutral-950">Welcome back</h1>
            <p className="mt-1 text-sm text-slate-500">Sign in to Policy Desk to manage customers and policies</p>
          </div>

          <div className="rounded-xl border border-neutral-200 bg-white p-6 shadow-[0_24px_60px_-28px_rgb(0_0_0/0.3)] lg:shadow-[0_1px_2px_rgb(0_0_0/0.04)]">
            <LoginForm next={sp.next} initialError={sp.error === "not_admin" ? "This account does not have agent access." : undefined} />
          </div>

          <ul className="mt-5 grid gap-2 lg:hidden">
            {POINTS.map((p) => (
              <li key={p.text} className="flex items-center gap-3 rounded-lg bg-white px-3 py-2.5 text-[13px] text-neutral-600 ring-1 ring-neutral-200">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-neutral-50 text-neutral-900 ring-1 ring-neutral-200">
                  <p.icon className="h-4 w-4" />
                </span>
                {p.text}
              </li>
            ))}
          </ul>

          <p className="mt-6 text-center text-sm text-slate-500">
            Policyholder?{" "}
            <Link href="/portal" className="font-medium text-neutral-950 underline decoration-neutral-300 underline-offset-4 hover:decoration-neutral-950">
              Open the policy portal
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
