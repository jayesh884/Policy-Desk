import { LogoMark } from "@/components/site/logo";

/** Shown instantly while the page loads (route-level loading state). */
export default function Loading() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <div className="flex items-center gap-3 rounded-2xl bg-white px-5 py-4 shadow-[0_20px_50px_-15px_rgb(30_27_75/0.3)] ring-1 ring-slate-200">
        <span className="relative flex h-10 w-10 items-center justify-center">
          <span className="absolute inset-0 animate-spin rounded-full border-[3px] border-indigo-100 border-t-indigo-600" />
          <LogoMark className="h-6 w-6" />
        </span>
        <span className="text-sm font-semibold text-slate-700">Loading…</span>
      </div>
    </div>
  );
}