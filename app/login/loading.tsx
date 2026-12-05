import { LogoMark } from "@/components/site/logo";

/** Shown instantly while the page loads (route-level loading state). */
export default function Loading() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-paper">
      <div className="flex items-center gap-3 rounded-2xl bg-white px-5 py-4 shadow-[0_20px_50px_-20px_rgb(17_59_51/0.4)] ring-1 ring-stone-200">
        <span className="relative flex h-10 w-10 items-center justify-center">
          <span className="absolute inset-0 animate-spin rounded-full border-[3px] border-brand-100 border-t-brand-700" />
          <LogoMark className="h-6 w-6" color="#113b33" />
        </span>
        <span className="text-sm font-semibold text-stone-700">Loading…</span>
      </div>
    </div>
  );
}