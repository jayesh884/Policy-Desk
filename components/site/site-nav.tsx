"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Briefcase, Menu, UserRound, X } from "lucide-react";
import { cn } from "@/lib/utils/cn";
import { Logo } from "./logo";

const LINKS = [
  { href: "#services", label: "Services" },
  { href: "#insurers", label: "Companies" },
  { href: "#about", label: "About" },
  { href: "#why", label: "Why me" },
  { href: "#contact", label: "Contact" },
];

export function SiteNav({ name, designation }: { name: string; designation: string }) {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  return (
    <header
      className={cn(
        "sticky top-0 z-50 transition-[background-color,box-shadow,border-color] duration-200",
        scrolled ? "border-b border-slate-200/70 bg-white/85 shadow-[0_4px_20px_-12px_rgb(15_23_42/0.25)] backdrop-blur-xl" : "border-b border-transparent bg-transparent",
      )}
    >
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <a href="#top" className="min-w-0" aria-label={`${name}, ${designation} — home`}>
          <Logo subtitle={designation} />
        </a>

        <nav className="hidden items-center gap-1 lg:flex" aria-label="Sections">
          {LINKS.map((l) => (
            <a key={l.href} href={l.href} className="rounded-lg px-3 py-2 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900">
              {l.label}
            </a>
          ))}
        </nav>

        <div className="hidden items-center gap-2 md:flex">
          <Link
            href="/portal"
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 shadow-sm transition-colors hover:border-indigo-200 hover:text-indigo-700"
          >
            <UserRound className="h-4 w-4" /> Customer login
          </Link>
          <Link
            href="/login"
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-slate-900 px-4 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-indigo-600"
          >
            <Briefcase className="h-4 w-4" /> Agent login
          </Link>
        </div>

        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 md:hidden"
          aria-label={open ? "Close menu" : "Open menu"}
          aria-expanded={open}
        >
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {open && (
        <div className="fixed inset-x-0 top-16 bottom-0 z-40 overflow-y-auto border-t border-slate-200 bg-white px-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-4 md:hidden">
          <nav className="flex flex-col" aria-label="Sections">
            {LINKS.map((l) => (
              <a key={l.href} href={l.href} onClick={() => setOpen(false)} className="border-b border-slate-100 py-3.5 text-base font-medium text-slate-800">
                {l.label}
              </a>
            ))}
          </nav>
          <div className="mt-6 grid gap-3">
            <Link href="/portal" className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-slate-200 font-semibold text-slate-800">
              <UserRound className="h-4 w-4" /> Customer login
            </Link>
            <Link href="/login" className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-slate-900 font-semibold text-white">
              <Briefcase className="h-4 w-4" /> Agent login
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
