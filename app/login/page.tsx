import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { LogoMark } from "@/components/site/logo";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Agent sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const sp = await searchParams;

  return (
    <div className="bg-soft-mesh relative flex min-h-dvh items-center justify-center px-4 py-16">
      <Link
        href="/"
        className="absolute left-4 top-4 inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white/90 px-3.5 text-sm font-semibold text-slate-700 shadow-sm backdrop-blur transition-colors hover:border-indigo-200 hover:text-indigo-700 sm:left-6 sm:top-6"
      >
        <ArrowLeft className="h-4 w-4" /> Back to home
      </Link>
      <div className="w-full max-w-sm animate-slide-up">
        <div className="mb-7 flex flex-col items-center text-center">
          <LogoMark className="mb-4 h-14 w-14 drop-shadow-[0_10px_20px_rgb(79_70_229/0.3)]" />
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Welcome back</h1>
          <p className="mt-1 text-sm text-slate-500">Sign in to Policy Desk to manage customers and policies</p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-[0_20px_50px_-20px_rgb(15_23_42/0.18)]">
          <LoginForm next={sp.next} initialError={sp.error === "not_admin" ? "This account does not have agent access." : undefined} />
        </div>

        <p className="mt-6 text-center text-sm text-slate-500">
          Policyholder?{" "}
          <Link href="/portal" className="font-medium text-indigo-600 hover:text-indigo-700">
            Open the policy portal
          </Link>
        </p>
      </div>
    </div>
  );
}
