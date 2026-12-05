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
            <LogoImg i={i} className="max-h-10 max-w-[150px] opacity-90 transition-opacity duration-200 hover:opacity-100 sm:max-h-11" />
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Grid of insurer cards with category chips. */
export function InsurerGrid() {
  const tone: Record<string, string> = {
    "Life insurance": "bg-brand-50 text-brand-800 ring-brand-200",
    "Health insurance": "bg-marigold-50 text-marigold-700 ring-marigold-200",
    "General & vehicle": "bg-stone-100 text-stone-600 ring-stone-200",
  };
  return (
    <ul className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4">
      {INSURERS.map((i) => (
        <li
          key={i.slug}
          className={cn(
            "group flex flex-col items-center rounded-2xl border bg-white p-4 text-center transition-[box-shadow,border-color] duration-200 hover:border-brand-200 hover:shadow-[0_14px_30px_-22px_rgb(17_59_51/0.45)] sm:p-5",
            "featured" in i && i.featured ? "border-brand-300" : "border-stone-200",
          )}
        >
          <div className="flex h-16 w-full items-center justify-center sm:h-20">
            <LogoImg i={i} className="max-h-12 max-w-[85%] sm:max-h-14" />
          </div>
          <p className="mt-3 text-sm font-semibold text-stone-900">{i.name}</p>
          <span className={cn("mt-1.5 rounded-md px-2 py-0.5 text-[11px] font-medium ring-1", tone[i.category])}>{i.category}</span>
        </li>
      ))}
    </ul>
  );
}
