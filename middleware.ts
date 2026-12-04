import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const ADMIN_PREFIXES = [
  "/dashboard",
  "/customers",
  "/policies",
  "/imports",
  "/dues",
  "/reminders",
  "/benefits",
  "/fup-history",
  "/fup-requests",
  "/audit-logs",
  "/portal-access",
  "/backup",
  "/settings",
  "/more",
  "/leads",
];

const SUPABASE_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

/**
 * Refreshes the admin's Supabase session cookie and keeps signed-out users
 * away from admin pages. Authorization (is the user an admin?) is enforced
 * again on the server in requireAdmin() and by RLS in the database.
 */
export async function middleware(request: NextRequest) {
  // Not configured yet: show setup instructions instead of crashing.
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !SUPABASE_KEY) {
    const url = request.nextUrl.clone();
    url.pathname = "/setup";
    url.search = "";
    return NextResponse.redirect(url);
  }

  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    SUPABASE_KEY,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
          response = NextResponse.next({ request });
          for (const { name, value, options } of cookiesToSet) response.cookies.set(name, value, options);
        },
      },
    },
  );

  // Local JWT verification (cached signing keys); refreshes the session only when it has expired.
  const { data } = await supabase.auth.getClaims();
  const user = data?.claims?.sub ? data.claims : null;

  const path = request.nextUrl.pathname;
  const isAdminPath = ADMIN_PREFIXES.some((p) => path === p || path.startsWith(`${p}/`));
  if (isAdminPath && !user) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    url.searchParams.set("next", path);
    return NextResponse.redirect(url);
  }
  if (path === "/login" && user) {
    const url = request.nextUrl.clone();
    url.pathname = "/dashboard";
    url.search = "";
    return NextResponse.redirect(url);
  }
  return response;
}

export const config = {
  // The customer portal (/portal) uses its own session and is not matched here.
  matcher: [
    "/login",
    "/dashboard/:path*",
    "/customers/:path*",
    "/policies/:path*",
    "/imports/:path*",
    "/dues/:path*",
    "/reminders/:path*",
    "/benefits/:path*",
    "/fup-history/:path*",
    "/fup-requests/:path*",
    "/audit-logs/:path*",
    "/portal-access/:path*",
    "/backup/:path*",
    "/settings/:path*",
    "/more/:path*",
    "/leads/:path*",
  ],
};
