import type { Config } from "tailwindcss";
import animate from "tailwindcss-animate";
import twColors from "tailwindcss/colors";

/*
 * Minimal mono theme: the old accent scales are remapped so every existing
 * `indigo-*` / `slate-*` / `sky-*` / `violet-*` class renders in greys.
 * `indigo` is the "ink" accent (600+ is near-black); the rest are plain neutral.
 * Status colours (emerald, amber, rose, red, yellow) stay as they are.
 */
const neutral = twColors.neutral;
const ink = {
  50: "#f5f5f5",
  100: "#ebebeb",
  200: "#dcdcdc",
  300: "#b4b4b4",
  400: "#8a8a8a",
  500: "#3f3f3f",
  600: "#171717",
  700: "#0a0a0a",
  800: "#0a0a0a",
  900: "#000000",
  950: "#000000",
};

const config: Config = {
  darkMode: ["class"],
  // lib/ holds class maps too (e.g. STATUS_TONE in lib/utils/policy-status.ts).
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./lib/**/*.{ts,tsx}"],
  theme: {
    container: { center: true, padding: "1rem", screens: { "2xl": "1400px" } },
    extend: {
      fontFamily: {
        sans: ["var(--font-sans)", "ui-sans-serif", "system-ui", "sans-serif"],
        mono: ["var(--font-mono)", "ui-monospace", "SFMono-Regular", "monospace"],
        // Public site only (home + login): warm serif for headings.
        display: ["var(--font-display)", "ui-serif", "Georgia", "serif"],
      },
      colors: {
        // Public site palette: deep teal (trust) + marigold (warmth) on warm paper.
        brand: {
          50: "#eef5f3",
          100: "#d6e7e2",
          200: "#adcfc6",
          300: "#7db1a4",
          400: "#4e8f80",
          500: "#2f7263",
          600: "#1f5a4e",
          700: "#174a40",
          800: "#113b33",
          900: "#0c2e28",
          950: "#071d19",
        },
        marigold: {
          50: "#fdf6e9",
          100: "#fae8c4",
          200: "#f5d08a",
          300: "#efb654",
          400: "#e9a23b",
          500: "#d4861f",
          600: "#b06a16",
          700: "#8a5114",
        },
        paper: "#faf7f1",
        indigo: ink,
        slate: neutral,
        gray: neutral,
        zinc: neutral,
        sky: neutral,
        cyan: neutral,
        violet: neutral,
        purple: neutral,
        fuchsia: neutral,
        border:      "hsl(var(--border))",
        input:       "hsl(var(--input))",
        ring:        "hsl(var(--ring))",
        background:  "hsl(var(--background))",
        foreground:  "hsl(var(--foreground))",
        primary:     { DEFAULT: "hsl(var(--primary))",     foreground: "hsl(var(--primary-foreground))" },
        secondary:   { DEFAULT: "hsl(var(--secondary))",   foreground: "hsl(var(--secondary-foreground))" },
        destructive: { DEFAULT: "hsl(var(--destructive))", foreground: "hsl(var(--destructive-foreground))" },
        muted:       { DEFAULT: "hsl(var(--muted))",       foreground: "hsl(var(--muted-foreground))" },
        accent:      { DEFAULT: "hsl(var(--accent))",      foreground: "hsl(var(--accent-foreground))" },
        popover:     { DEFAULT: "hsl(var(--popover))",     foreground: "hsl(var(--popover-foreground))" },
        card:        { DEFAULT: "hsl(var(--card))",        foreground: "hsl(var(--card-foreground))" },
        success:     { DEFAULT: "hsl(var(--success))",     foreground: "hsl(var(--success-foreground))" },
        warning:     { DEFAULT: "hsl(var(--warning))",     foreground: "hsl(var(--warning-foreground))" },
        sidebar: {
          DEFAULT:    "hsl(var(--sidebar))",
          foreground: "hsl(var(--sidebar-foreground))",
          muted:      "hsl(var(--sidebar-muted))",
          accent:     "hsl(var(--sidebar-accent))",
        },
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
        xl: "calc(var(--radius) + 4px)",
        "2xl": "calc(var(--radius) + 8px)",
      },
      boxShadow: {
        card:     "0 1px 2px 0 rgb(0 0 0 / 0.04)",
        elevated: "0 8px 24px -8px rgb(0 0 0 / 0.12), 0 1px 2px 0 rgb(0 0 0 / 0.04)",
        glow:     "0 0 0 1px rgb(0 0 0 / 0.08)",
        "glow-sm":"0 0 0 1px rgb(0 0 0 / 0.06)",
        glass:    "0 8px 32px 0 rgb(0 0 0 / 0.10)",
      },
      keyframes: {
        "accordion-down": { from: { height: "0" }, to: { height: "var(--radix-accordion-content-height)" } },
        "accordion-up":   { from: { height: "var(--radix-accordion-content-height)" }, to: { height: "0" } },
        "fade-in":        { from: { opacity: "0" }, to: { opacity: "1" } },
        "slide-up":       { from: { opacity: "0", transform: "translateY(14px)" }, to: { opacity: "1", transform: "translateY(0)" } },
        "shimmer":        { from: { backgroundPosition: "200% 0" }, to: { backgroundPosition: "-200% 0" } },
        "pulse-glow":     {
          "0%, 100%": { boxShadow: "0 0 0 0 rgb(0 0 0 / 0)" },
          "50%":       { boxShadow: "0 0 0 8px rgb(0 0 0 / 0.08)" },
        },
        "orb-float": {
          "0%, 100%": { transform: "translateY(0px) scale(1)" },
          "50%":      { transform: "translateY(-24px) scale(1.05)" },
        },
      },
      animation: {
        "accordion-down": "accordion-down 0.2s ease-out",
        "accordion-up":   "accordion-up 0.2s ease-out",
        "fade-in":        "fade-in 0.4s ease both",
        "slide-up":       "slide-up 0.45s cubic-bezier(0.16,1,0.3,1) both",
        "shimmer":        "shimmer 1.8s infinite",
        "pulse-glow":     "pulse-glow 2.5s ease-in-out infinite",
        "orb-float":      "orb-float 8s ease-in-out infinite",
      },
    },
  },
  plugins: [animate],
};

export default config;
