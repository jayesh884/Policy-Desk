import { useId } from "react";
import { cn } from "@/lib/utils/cn";
import { AGENT } from "@/lib/agent-profile";

/** Shield monogram — the brand mark used on the site, admin panel and favicon. */
export function LogoMark({ className, color = "#0a0a0a" }: { className?: string; color?: string }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg viewBox="0 0 40 40" className={cn("h-9 w-9 shrink-0", className)} role="img" aria-label={`${AGENT.name} logo`}>
      <defs>
        <linearGradient id={`hl-${id}`} x1="20" y1="3" x2="20" y2="22" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#fff" stopOpacity="0.14" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d="M20 2.5 34.5 7.6v11.1c0 9.3-6.2 16.4-14.5 18.9C11.7 35.1 5.5 28 5.5 18.7V7.6Z" fill={color} />
      <path d="M20 2.5 34.5 7.6v8.9C27 13 13 13 5.5 16.5V7.6Z" fill={`url(#hl-${id})`} />
      <text
        x="20"
        y="24.6"
        textAnchor="middle"
        fontFamily="var(--font-sans), ui-sans-serif, system-ui, sans-serif"
        fontWeight="700"
        fontSize="13.5"
        letterSpacing="-0.4"
        fill="#fff"
      >
        JS
      </text>
    </svg>
  );
}

/** Mark + wordmark. `tone="dark"` for dark backgrounds. */
export function Logo({
  tone = "light",
  subtitle = AGENT.designation,
  className,
  markColor,
}: {
  tone?: "light" | "dark";
  subtitle?: string;
  className?: string;
  markColor?: string;
}) {
  return (
    <span className={cn("flex min-w-0 items-center gap-2.5", className)}>
      <LogoMark color={markColor} />
      <span className="min-w-0 leading-tight">
        <span className={cn("block truncate text-[15px] font-semibold tracking-[-0.01em]", tone === "dark" ? "text-white" : "text-stone-900")}>
          {AGENT.name}
        </span>
        <span className={cn("block truncate text-[11px] font-medium", tone === "dark" ? "text-brand-200/70" : "text-stone-500")}>{subtitle}</span>
      </span>
    </span>
  );
}
