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
        scrolled ? "border-b border-neutral-200 bg-white/80 backdrop-blur-xl" : "border-b border-transparent bg-transparent",
      )}
    >
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <a href="#top" className="min-w-0" aria-label={`${name}, ${designation} — home`}>
          <Logo subtitle={designation} />
        </a>

        <nav className="hidden items-center gap-1 lg:flex" aria-label="Sections">
          {LINKS.map((l) => (
            <a key={l.href} href={l.href} className="rounded-full px-3 py-1.5 text-sm text-neutral-500 transition-colors hover:text-neutral-950">
              {l.label}
            </a>
          ))}
        </nav>

        <div className="hidden items-center gap-2 md:flex">
          <Link
            href="/portal"
            className="inline-flex h-9 items-center gap-2 rounded-full border border-neutral-200 bg-white px-4 text-sm font-medium text-neutral-800 transition-colors hover:border-neutral-300 hover:bg-neutral-50"
          >
            <UserRound className="h-4 w-4" /> Customer login
          </Link>
          <Link
            href="/login"
            className="inline-flex h-9 items-center gap-2 rounded-full bg-neutral-950 px-4 text-sm font-medium text-white transition-colors hover:bg-neutral-800"
          >
            <Briefcase className="h-4 w-4" /> Agent login
          </Link>
        </div>

        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="flex h-10 w-10 items-center justify-center rounded-full border border-neutral-200 bg-white text-neutral-800 md:hidden"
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
            <Link href="/portal" className="inline-flex h-12 items-center justify-center gap-2 rounded-full border border-neutral-200 font-medium text-neutral-900">
              <UserRound className="h-4 w-4" /> Customer login
            </Link>
            <Link href="/login" className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-neutral-950 font-medium text-white">
              <Briefcase className="h-4 w-4" /> Agent login
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
