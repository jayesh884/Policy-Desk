"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { LogoMark } from "@/components/site/logo";

/**
 * App-wide navigation feedback:
 *  - the clicked link/button gets `data-nav-pending` at once (CSS shows a small spinner on it);
 *  - a thin top progress bar appears immediately;
 *  - if the page takes longer than ~400 ms, a branded loader card fades in.
 * Everything clears when the new route has rendered.
 */
export function NavigationProgress() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [active, setActive] = useState(false);
  const [slow, setSlow] = useState(false);
  const pendingEl = useRef<Element | null>(null);

  const clear = () => {
    setActive(false);
    setSlow(false);
    pendingEl.current?.removeAttribute("data-nav-pending");
    pendingEl.current = null;
  };

  // Route changed → navigation finished.
  useEffect(() => {
    clear();
  }, [pathname, searchParams]);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a");
      if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
      const href = a.getAttribute("href");
      if (!href || href.startsWith("#") || href.startsWith("mailto:") || href.startsWith("tel:")) return;
      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      // Route handlers (file downloads) do not trigger a client navigation.
      if (/\/(report|file|export|statement|download)$/.test(url.pathname)) return;
      if (url.pathname === window.location.pathname && url.search === window.location.search) return;
      pendingEl.current?.removeAttribute("data-nav-pending");
      a.setAttribute("data-nav-pending", "");
      pendingEl.current = a;
      setActive(true);
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  useEffect(() => {
    if (!active) return;
    const slowT = setTimeout(() => setSlow(true), 400);
    // Safety: never stay visible forever (e.g. navigation cancelled).
    const doneT = setTimeout(clear, 15000);
    return () => {
      clearTimeout(slowT);
      clearTimeout(doneT);
    };
  }, [active]);

  if (!active) return null;
  return (
    <>
      <div className="pointer-events-none fixed inset-x-0 top-0 z-[100] h-[3px] overflow-hidden bg-indigo-100/70" role="progressbar" aria-label="Loading page">
        <div className="h-full w-full origin-left bg-gradient-to-r from-indigo-500 via-sky-400 to-indigo-500" style={{ animation: "nav-progress 1s ease-in-out infinite" }} />
      </div>
      {slow && (
        <div className="pointer-events-none fixed inset-0 z-[99] flex items-center justify-center bg-white/40 backdrop-blur-[1px] animate-in fade-in-0">
          <div className="flex items-center gap-3 rounded-2xl bg-white px-5 py-4 shadow-[0_20px_50px_-15px_rgb(30_27_75/0.35)] ring-1 ring-slate-200">
            <span className="relative flex h-10 w-10 items-center justify-center">
              <span className="absolute inset-0 animate-spin rounded-full border-[3px] border-indigo-100 border-t-indigo-600" />
              <LogoMark className="h-6 w-6" />
            </span>
            <span className="text-sm font-semibold text-slate-700">Loading…</span>
          </div>
        </div>
      )}
    </>
  );
}
