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
    <>
    <header
      className={cn(
        "sticky top-0 z-50 transition-[background-color,box-shadow,border-color] duration-200",
        open ? "border-b border-stone-200 bg-paper" : scrolled ? "border-b border-stone-200/80 bg-paper/90 backdrop-blur-md" : "border-b border-transparent bg-transparent",
      )}
    >
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <a href="#top" className="min-w-0" aria-label={`${name}, ${designation} — home`}>
          <Logo subtitle={designation} markColor="#113b33" />
        </a>

        <nav className="hidden items-center gap-1 lg:flex" aria-label="Sections">
          {LINKS.map((l) => (
            <a key={l.href} href={l.href} className="rounded-full px-3 py-1.5 text-sm font-medium text-stone-600 transition-colors hover:text-brand-800">
              {l.label}
            </a>
          ))}
        </nav>

        <div className="hidden items-center gap-2 md:flex">
          <Link
            href="/portal"
            className="inline-flex h-10 items-center gap-2 rounded-full border border-stone-300 bg-white px-4 text-sm font-medium text-stone-800 transition-colors hover:border-brand-300 hover:text-brand-800"
          >
            <UserRound className="h-4 w-4" /> Customer login
          </Link>
          <Link
            href="/login"
            className="inline-flex h-10 items-center gap-2 rounded-full bg-brand-800 px-4 text-sm font-medium text-white transition-colors hover:bg-brand-700"
          >
            <Briefcase className="h-4 w-4" /> Agent login
          </Link>
        </div>

        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="flex h-11 w-11 items-center justify-center rounded-full border border-stone-300 bg-white text-stone-800 md:hidden"
          aria-label={open ? "Close menu" : "Open menu"}
          aria-expanded={open}
        >
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>
    </header>

      {/* Outside <header>: its backdrop blur would otherwise clip this fixed panel to the header's height. */}
      {open && (
        <div className="page-enter fixed inset-x-0 top-16 bottom-0 z-40 overflow-y-auto border-t border-stone-200 bg-paper px-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-4 md:hidden">
          <nav className="flex flex-col" aria-label="Sections">
            {LINKS.map((l) => (
              <a key={l.href} href={l.href} onClick={() => setOpen(false)} className="border-b border-stone-200 py-4 text-lg font-medium text-stone-800">
                {l.label}
              </a>
            ))}
          </nav>
          <div className="mt-6 grid gap-3">
            <Link href="/portal" className="inline-flex h-12 items-center justify-center gap-2 rounded-full border border-stone-300 bg-white font-medium text-stone-900">
              <UserRound className="h-4 w-4" /> Customer login
            </Link>
            <Link href="/login" className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-brand-800 font-medium text-white">
              <Briefcase className="h-4 w-4" /> Agent login
            </Link>
          </div>
        </div>
      )}
    </>
  );
}
