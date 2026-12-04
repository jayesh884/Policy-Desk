"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import {
  ChevronsLeft,
  ChevronsRight,
  FileUp,
  Globe,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageCircle,
  ScrollText,
  Settings,
  Users,
} from "lucide-react";
import { cn } from "@/lib/utils/cn";
import { NAV_SECTIONS, isActive } from "./nav-config";
import { LogoMark } from "@/components/site/logo";
import { signOutAction } from "@/app/login/actions";

/*
 * Responsive navigation:
 *   < md  phones          white top bar + floating bottom navigation
 *   md–lg tablets          68px icon rail
 *   ≥ lg  laptops/desktop  248px sidebar, collapsible to the icon rail
 */

function initialsOf(name: string) {
  return (
    name
      .split(/\s+/)
      .map((p) => p[0])
      .join("")
      .slice(0, 2)
      .toUpperCase() || "A"
  );
}

function Avatar({ initials, className }: { initials: string; className?: string }) {
  return (
    <span
      className={cn(
        "flex shrink-0 items-center justify-center rounded-full bg-neutral-900 text-[11px] font-semibold text-white ring-2 ring-white",
        className,
      )}
    >
      {initials}
    </span>
  );
}

function UserMenu({
  name,
  email,
  trigger,
  side,
}: {
  name: string;
  email: string;
  trigger: React.ReactNode;
  side: "top" | "bottom";
}) {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>{trigger}</DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          side={side}
          sideOffset={8}
          collisionPadding={12}
          className="z-50 min-w-[230px] rounded-lg border border-neutral-200 bg-white p-1 text-sm shadow-[0_12px_32px_-12px_rgb(0_0_0/0.25)] animate-fade-in"
        >
          <div className="mb-1 border-b border-neutral-100 px-2.5 pb-2.5 pt-2">
            <p className="truncate text-[13px] font-semibold text-slate-900">{name}</p>
            <p className="truncate text-[11.5px] text-slate-500">{email}</p>
          </div>
          <DropdownMenu.Item asChild>
            <Link
              href="/"
              className="flex cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-slate-700 outline-none hover:bg-slate-100 focus:bg-slate-100"
            >
              <Globe className="h-4 w-4 text-slate-400" /> Back to home page
            </Link>
          </DropdownMenu.Item>
          <DropdownMenu.Item asChild>
            <Link
              href="/settings"
              className="flex cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-slate-700 outline-none hover:bg-slate-100 focus:bg-slate-100"
            >
              <Settings className="h-4 w-4 text-slate-400" /> Settings
            </Link>
          </DropdownMenu.Item>
          <DropdownMenu.Separator className="my-1 h-px bg-slate-100" />
          <DropdownMenu.Item
            onSelect={() => void signOutAction()}
            className="flex cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-rose-600 outline-none hover:bg-rose-50 focus:bg-rose-50"
          >
            <LogOut className="h-4 w-4" /> Sign out
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

const BOTTOM_NAV = [
  { href: "/dashboard", label: "Home", icon: LayoutDashboard, match: ["/dashboard", "/dues"] },
  { href: "/customers", label: "Customers", icon: Users, match: ["/customers"] },
  { href: "/policies", label: "Policies", icon: ScrollText, match: ["/policies"] },
  { href: "/reminders", label: "Reminders", icon: MessageCircle, match: ["/reminders"] },
  { href: "/imports", label: "Imports", icon: FileUp, match: ["/imports"] },
  { href: "/more", label: "More", icon: Menu, match: ["/more", "/leads", "/benefits", "/fup-requests", "/fup-history", "/audit-logs", "/portal-access", "/backup", "/settings"] },
];

export function AppShell({ children, user }: { children: React.ReactNode; user: { name: string; email: string } }) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    try {
      setCollapsed(localStorage.getItem("sidebar-collapsed") === "1");
    } catch {
      /* storage unavailable */
    }
  }, []);

  const toggle = () =>
    setCollapsed((c) => {
      try {
        localStorage.setItem("sidebar-collapsed", c ? "0" : "1");
      } catch {
        /* ignore */
      }
      return !c;
    });

  // Classes that only apply when the sidebar is in its full-width state (lg+, not collapsed).
  const wide = (cls: string) => (collapsed ? "" : cls);
  const initials = initialsOf(user.name);

  return (
    <div className="min-h-dvh bg-background">

      {/* ── Sidebar ── */}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-40 hidden w-[68px] flex-col border-r border-neutral-200 bg-sidebar transition-[width] duration-200 md:flex",
          wide("lg:w-[240px]"),
        )}
      >
        <div className={cn("flex h-14 shrink-0 items-center justify-center border-b border-neutral-200/70 px-3", wide("lg:justify-start lg:px-4"))}>
          <Link href="/dashboard" className="flex min-w-0 items-center gap-3" aria-label="Policy Desk home">
            <LogoMark className="h-7 w-7" />
            <span className={cn("hidden min-w-0 leading-tight", wide("lg:block"))}>
              <span className="block truncate text-[14px] font-semibold tracking-[-0.01em] text-neutral-950">Policy Desk</span>
              <span className="block truncate text-[11px] text-neutral-500">LIC Agent Portal</span>
            </span>
          </Link>
        </div>

        <nav className="scrollbar-thin min-h-0 flex-1 overflow-y-auto px-2.5 pb-3 pt-3" aria-label="Main">
          {NAV_SECTIONS.map((section, si) => (
            <div key={section.title} className={cn(si > 0 && "mt-4 border-t border-neutral-200/70 pt-4", wide("lg:mt-5 lg:border-0 lg:pt-0"))}>
              <p className={cn("mb-1 hidden px-2.5 text-[11px] font-medium text-neutral-400", wide("lg:block"))}>
                {section.title}
              </p>
              <ul className="space-y-0.5">
                {section.items.map((item) => {
                  const active = isActive(pathname, item.href);
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        title={item.label}
                        aria-current={active ? "page" : undefined}
                        className={cn(
                          "group relative flex h-8 items-center justify-center gap-2.5 rounded-md px-2.5 text-[13.5px] transition-[background-color,color,box-shadow] duration-150",
                          wide("lg:justify-start"),
                          active
                            ? "bg-white font-medium text-neutral-950 shadow-[0_1px_2px_rgb(0_0_0/0.06),0_0_0_1px_rgb(0_0_0/0.06)]"
                            : "text-neutral-600 hover:bg-neutral-200/50 hover:text-neutral-950",
                        )}
                      >
                        <item.icon
                          className={cn("h-4 w-4 shrink-0 transition-colors duration-150", active ? "text-neutral-950" : "text-neutral-400 group-hover:text-neutral-700")}
                        />
                        <span className={cn("hidden truncate", wide("lg:inline"))}>{item.label}</span>
                                              </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        <div className="shrink-0 border-t border-neutral-200/70 p-2.5">
          <UserMenu
            name={user.name}
            email={user.email}
            side="top"
            trigger={
              <button
                className={cn(
                  "flex w-full items-center justify-center gap-2.5 rounded-md p-1.5 text-left transition-colors hover:bg-neutral-200/50 focus:outline-none focus-visible:ring-2 focus-visible:ring-neutral-300",
                  wide("lg:justify-start"),
                )}
                aria-label="Account menu"
              >
                <Avatar initials={initials} className="h-8 w-8" />
                <span className={cn("hidden min-w-0", wide("lg:block"))}>
                  <span className="block truncate text-[13px] font-semibold text-slate-900">{user.name}</span>
                  <span className="block truncate text-[11px] text-slate-500">{user.email}</span>
                </span>
              </button>
            }
          />
          <Link
            href="/"
            title="Back to home page"
            className={cn(
              "mt-1 flex h-8 items-center justify-center gap-1.5 rounded-md text-[12px] font-medium text-neutral-600 transition-colors hover:bg-neutral-200/50 hover:text-neutral-950",
            )}
          >
            <Globe className="h-4 w-4" />
            <span className={cn("hidden", wide("lg:inline"))}>Back to home page</span>
          </Link>
          <div className={cn("mt-1 flex flex-col gap-1", wide("lg:flex-row"))}>
            <form action={signOutAction} className="flex-1">
              <button
                type="submit"
                title="Sign out"
                className="flex h-8 w-full items-center justify-center gap-1.5 rounded-md text-[12px] font-medium text-neutral-600 transition-colors hover:bg-rose-50 hover:text-rose-600"
              >
                <LogOut className="h-4 w-4" />
                <span className={cn("hidden", wide("lg:inline"))}>Sign out</span>
              </button>
            </form>
            <button
              onClick={toggle}
              className="hidden h-8 flex-1 items-center justify-center gap-1.5 rounded-md text-[12px] font-medium text-neutral-400 transition-colors hover:bg-neutral-200/50 hover:text-neutral-800 lg:flex"
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            >
              {collapsed ? (
                <ChevronsRight className="h-4 w-4" />
              ) : (
                <>
                  <ChevronsLeft className="h-4 w-4" /> Collapse
                </>
              )}
            </button>
          </div>
        </div>
      </aside>

      {/* ── Phone header ── */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-neutral-200 bg-white/80 px-4 backdrop-blur-xl md:hidden">
        <Link href="/dashboard" className="flex items-center gap-2.5">
          <LogoMark className="h-7 w-7" />
          <span className="text-[15px] font-semibold tracking-[-0.01em] text-neutral-950">Policy Desk</span>
        </Link>
        <UserMenu
          name={user.name}
          email={user.email}
          side="bottom"
          trigger={
            <button className="rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300" aria-label="Account menu">
              <Avatar initials={initials} className="h-8 w-8" />
            </button>
          }
        />
      </header>

      {/* ── Content ── */}
      <main className={cn("min-w-0 pb-safe-nav transition-[padding] duration-200 md:pb-10 md:pl-[68px]", wide("lg:pl-[240px]"))}>
        <div className="mx-auto w-full min-w-0 max-w-[1400px] px-4 py-5 sm:px-6 md:py-8 xl:px-10">{children}</div>
      </main>

      {/* ── Phone bottom navigation ── */}
      <nav
        className="fixed inset-x-3 z-40 rounded-xl border border-neutral-200 bg-white/90 shadow-[0_8px_30px_-8px_rgb(0_0_0/0.2)] backdrop-blur-xl md:hidden"
        style={{ bottom: "calc(0.5rem + env(safe-area-inset-bottom))" }}
        aria-label="Primary"
      >
        <ul className="grid h-16 grid-cols-6 px-0.5">
          {BOTTOM_NAV.map((item) => {
            const active = item.match.some((m) => pathname === m || pathname.startsWith(`${m}/`));
            return (
              <li key={item.href} className="min-w-0">
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex h-full flex-col items-center justify-center gap-1 text-[10px] font-medium transition-colors min-[400px]:text-[10.5px]",
                    active ? "text-neutral-950" : "text-neutral-400 active:text-neutral-800",
                  )}
                >
                  <span className={cn("flex h-7 w-10 items-center justify-center rounded-md transition-colors", active && "bg-neutral-900 text-white")}>
                    <item.icon className="h-[19px] w-[19px]" />
                  </span>
                  <span className="max-w-full truncate px-0.5">{item.label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
