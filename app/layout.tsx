import type { Metadata, Viewport } from "next";
import { Fraunces, Geist, Geist_Mono } from "next/font/google";
import { Suspense } from "react";
import { Toaster } from "sonner";
import { NavigationProgress } from "@/components/layout/navigation-progress";
import "./globals.css";

const font = Geist({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});
const display = Fraunces({
  subsets: ["latin"],
  variable: "--font-display",
  display: "swap",
  axes: ["opsz", "SOFT"],
});
const mono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "Policy Desk", template: "%s · Policy Desk" },
  description: "Customer and policy management for an LIC agent.",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#ffffff",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-scroll-behavior="smooth" className={`${font.variable} ${mono.variable} ${display.variable}`}>
      <body className="min-h-screen min-h-dvh font-sans">
        <Suspense fallback={null}>
          <NavigationProgress />
        </Suspense>
        {children}
        <Toaster position="top-center" richColors closeButton toastOptions={{ className: "!rounded-lg !border-border !shadow-elevated" }} />
      </body>
    </html>
  );
}
