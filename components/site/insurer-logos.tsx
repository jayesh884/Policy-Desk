import Image from "next/image";
import { INSURERS } from "@/lib/agent-profile";
import { cn } from "@/lib/utils/cn";

type Insurer = (typeof INSURERS)[number];

function LogoImg({ i, className }: { i: Insurer; className?: string }) {
  return (
    <Image
      src={`/insurers/${i.slug}.webp`}
      alt={`${i.name} logo`}
      width={i.w}
      height={i.h}
      className={cn("h-auto w-auto object-contain", className)}
    />
  );
}

/** Infinite logo marquee (pauses on hover, static for reduced-motion users). */
export function InsurerMarquee() {
  const row = [...INSURERS, ...INSURERS];
  return (
    <div className="group relative overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_10%,black_90%,transparent)]">
      <ul className="flex w-max animate-[marquee_36s_linear_infinite] items-center py-2 group-hover:[animation-play-state:paused] motion-reduce:animate-none">
        {row.map((i, idx) => (
          <li key={`${i.slug}-${idx}`} aria-hidden={idx >= INSURERS.length} className="flex h-12 shrink-0 items-center pr-12 sm:pr-16">
            <LogoImg i={i} className="max-h-10 max-w-[150px] opacity-80 grayscale-[35%] transition duration-200 hover:opacity-100 hover:grayscale-0 sm:max-h-11" />
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Grid of insurer cards with category chips. */
export function InsurerGrid() {
  const tone: Record<string, string> = {
    "Life insurance": "bg-indigo-50 text-indigo-700 ring-indigo-100",
    "Health insurance": "bg-rose-50 text-rose-700 ring-rose-100",
    "General & vehicle": "bg-sky-50 text-sky-700 ring-sky-100",
  };
  return (
    <ul className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4">
      {INSURERS.map((i) => (
        <li
          key={i.slug}
          className={cn(
            "group flex flex-col items-center rounded-2xl border bg-white p-4 text-center transition-[box-shadow,transform,border-color] duration-200 hover:-translate-y-1 hover:shadow-[0_20px_40px_-24px_rgb(30_27_75/0.35)] sm:p-5",
            "featured" in i && i.featured ? "border-indigo-200 ring-1 ring-indigo-100" : "border-slate-200/80",
          )}
        >
          <div className="flex h-16 w-full items-center justify-center sm:h-20">
            <LogoImg i={i} className="max-h-12 max-w-[85%] sm:max-h-14" />
          </div>
          <p className="mt-3 text-sm font-semibold text-slate-900">{i.name}</p>
          <span className={cn("mt-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1", tone[i.category])}>{i.category}</span>
        </li>
      ))}
    </ul>
  );
}
