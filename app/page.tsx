import Link from "next/link";
import { ArrowRight, Briefcase, ShieldCheck, UserRound } from "lucide-react";

export default function Home() {
  return (
    <div className="bg-soft-mesh flex min-h-dvh flex-col items-center justify-center px-4 py-12">
      <div className="flex w-full flex-col items-center animate-slide-up">
        <div className="mb-10 flex flex-col items-center text-center">
          <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-sky-500 text-white shadow-lg shadow-indigo-500/25">
            <ShieldCheck className="h-7 w-7" />
          </span>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">Policy Desk</h1>
          <p className="mt-2 max-w-sm text-sm text-slate-500 sm:text-base">Policy information from your LIC agent&apos;s office</p>
        </div>

        <div className="grid w-full max-w-xl gap-4 sm:grid-cols-2">
          {[
            {
              href: "/portal",
              icon: UserRound,
              title: "I'm a policyholder",
              text: "View your policy, premium and due details.",
              tint: "bg-indigo-50 text-indigo-600",
            },
            {
              href: "/login",
              icon: Briefcase,
              title: "Agent sign in",
              text: "Manage customers, policies and monthly imports.",
              tint: "bg-sky-50 text-sky-600",
            },
          ].map((c) => (
            <Link
              key={c.href}
              href={c.href}
              className="group relative rounded-2xl border border-slate-200/80 bg-white p-6 shadow-[0_1px_2px_rgb(15_23_42/0.04)] transition-[border-color,box-shadow,transform] duration-150 hover:-translate-y-0.5 hover:border-indigo-200 hover:shadow-[0_16px_40px_-16px_rgb(79_70_229/0.3)]"
            >
              <span className={`mb-4 flex h-10 w-10 items-center justify-center rounded-xl ${c.tint}`}>
                <c.icon className="h-5 w-5" />
              </span>
              <p className="font-semibold text-slate-900">{c.title}</p>
              <p className="mt-1 text-sm leading-snug text-slate-500">{c.text}</p>
              <ArrowRight className="absolute right-5 top-6 h-4 w-4 text-slate-300 transition-all group-hover:right-4 group-hover:text-indigo-500" />
            </Link>
          ))}
        </div>

        <p className="mt-10 max-w-md text-center text-xs text-slate-400">
          Independent agent portal · Not an official LIC of India website ·{" "}
          <a href="https://licindia.in" className="underline decoration-dotted hover:text-slate-600">
            licindia.in
          </a>
        </p>
      </div>
    </div>
  );
}
