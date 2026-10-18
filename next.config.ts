import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Lets a production build run alongside "next dev" without sharing the .next folder.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // The floating dev badge overlapped the mobile bottom navigation; build errors still show as an overlay.
  devIndicators: false,
  serverExternalPackages: ["unpdf", "jspdf", "jspdf-autotable", "exceljs", "fontkit"],
  // The full backup embeds the schema migrations; ship them with that route on serverless hosts.
  outputFileTracingIncludes: {
    "/backup/download": ["./supabase/migrations/**/*.sql"],
    // Hindi / Gujarati PDFs read the Noto fonts from disk.
    "/customers/[id]/export": ["./lib/assets/fonts/*.ttf"],
    "/customers/[id]/family-export": ["./lib/assets/fonts/*.ttf"],
    "/policies/export": ["./lib/assets/fonts/*.ttf"],
    "/portal/statement": ["./lib/assets/fonts/*.ttf"],
  },
  experimental: {
    serverActions: {
      // Vercel caps request bodies at 4.5 MB; uploads are validated to 4 MB in lib/importers/file-validation.ts.
      bodySizeLimit: "5mb",
    },
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
