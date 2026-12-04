import {
  CalendarClock,
  FileSpreadsheet,
  FileText,
  History,
  LayoutDashboard,
  ListChecks,
  ReceiptIndianRupee,
  ScrollText,
  Settings,
  ShieldCheck,
  Users,
  FolderClock,
  BellRing,
  MessageCircle,
  MessageSquareText,
  DatabaseBackup,
  Gift,
  ClipboardList,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
}

export const NAV_SECTIONS: { title: string; items: NavItem[] }[] = [
  {
    title: "Overview",
    items: [
      { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
      { href: "/customers", label: "Customers", icon: Users },
      { href: "/leads", label: "Leads", icon: ClipboardList },
      { href: "/policies", label: "Policy Master", icon: ScrollText },
      { href: "/dues", label: "Upcoming Dues", icon: CalendarClock },
      { href: "/reminders", label: "Reminders", icon: MessageCircle },
      { href: "/messages", label: "WhatsApp Messages", icon: MessageSquareText },
      { href: "/benefits", label: "Benefits & Maturity", icon: Gift },
    ],
  },
  {
    title: "Imports",
    items: [
      { href: "/imports/excel", label: "Import Master Excel", icon: FileSpreadsheet },
      { href: "/imports/premium-due", label: "Premium Due List", icon: FileText },
      { href: "/imports/commission", label: "Commission Bills", icon: ReceiptIndianRupee },
      { href: "/imports", label: "Import History", icon: FolderClock },
    ],
  },
  {
    title: "Records",
    items: [
      { href: "/fup-requests", label: "Customer Updates", icon: BellRing },
      { href: "/fup-history", label: "F.U.P. History", icon: History },
      { href: "/audit-logs", label: "Audit Logs", icon: ListChecks },
      { href: "/portal-access", label: "Portal Access", icon: ShieldCheck },
      { href: "/backup", label: "Backup", icon: DatabaseBackup },
      { href: "/settings", label: "Settings", icon: Settings },
    ],
  },
];

export function isActive(pathname: string, href: string): boolean {
  if (href === "/imports") return pathname === "/imports" || /^\/imports\/[0-9a-f-]{36}/.test(pathname);
  return pathname === href || pathname.startsWith(`${href}/`);
}
