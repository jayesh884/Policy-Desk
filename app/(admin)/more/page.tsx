import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { NAV_SECTIONS } from "@/components/layout/nav-config";
import { PageHeader } from "@/components/ui/misc";

export const metadata = { title: "More" };

export default function MorePage() {
  return (
    <>
      <PageHeader title="More" description="All sections of the portal" />
      <div className="space-y-5">
        {NAV_SECTIONS.map((section) => (
          <section key={section.title}>
            <h2 className="mb-2 px-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">{section.title}</h2>
            <ul className="divide-y overflow-hidden rounded-lg border bg-card shadow-card">
              {section.items.map((item) => (
                <li key={item.href}>
                  <Link href={item.href} className="flex items-center gap-3 px-4 py-3.5 active:bg-muted">
                    <span className="flex h-9 w-9 items-center justify-center rounded-md bg-accent text-primary">
                      <item.icon className="h-[18px] w-[18px]" />
                    </span>
                    <span className="flex-1 text-sm font-medium">{item.label}</span>
                    <ChevronRight className="h-4 w-4 text-muted-foreground" />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}
