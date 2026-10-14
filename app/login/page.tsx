import type { Metadata } from "next";
import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Agent sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const sp = await searchParams;

  return (
    <div className="bg-soft-mesh flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm animate-slide-up">
        <div className="mb-7 flex flex-col items-center text-center">
          <span className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-sky-500 text-white shadow-lg shadow-indigo-500/25">
            <ShieldCheck className="h-6 w-6" />
          </span>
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
