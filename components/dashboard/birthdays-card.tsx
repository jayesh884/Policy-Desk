"use client";

import { useState } from "react";
import Link from "next/link";
import { Cake, MessageCircle, PartyPopper } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/primitives";
import { PanelBar, PanelTitle } from "@/components/dashboard/kpi";
import { EmptyState } from "@/components/ui/misc";
import { cn } from "@/lib/utils/cn";
import { formatDate } from "@/lib/utils/format";
import { birthdayMessage } from "@/lib/messages/templates";
import { MessageLangPicker, useMessageKit, useSendMessage } from "@/components/messages/message-kit";

export interface Birthday {
  id: string;
  full_name: string;
  date_of_birth: string;
  mobile_number: string | null;
  next_birthday: string;
  turning: number;
  days_left: number;
}

const TABS = [
  { key: "today", label: "Today", max: 0 },
  { key: "week", label: "7 days", max: 7 },
  { key: "month", label: "30 days", max: 30 },
] as const;

function when(days: number): string {
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  return `In ${days} days`;
}

const weekday = (iso: string) => new Intl.DateTimeFormat("en-IN", { weekday: "short", timeZone: "UTC" }).format(new Date(`${iso}T00:00:00Z`));

/** Upcoming customer birthdays with age and a one-click WhatsApp wish. */
export function BirthdaysCard({ birthdays }: { birthdays: Birthday[] }) {
  const todayCount = birthdays.filter((b) => b.days_left === 0).length;
  const [tab, setTab] = useState<(typeof TABS)[number]["key"]>(todayCount ? "today" : "week");
  const kit = useMessageKit();
  const send = useSendMessage();
  const max = TABS.find((t) => t.key === tab)!.max;
  const list = birthdays.filter((b) => b.days_left <= max);

  return (
    <Card className="overflow-hidden">
      <PanelBar tone="pink" />
      <CardHeader className="flex-row items-start justify-between gap-3 space-y-0">
        <div className="min-w-0">
          <CardTitle>
            <PanelTitle icon={Cake} tone="pink">
              Upcoming birthdays
            </PanelTitle>
          </CardTitle>
          <CardDescription>
            {todayCount ? `${todayCount} today · ` : ""}
            {birthdays.length} in the next 30 days
          </CardDescription>
          <MessageLangPicker className="mt-2" />
        </div>
        <div className="flex shrink-0 rounded-lg bg-slate-100 p-0.5 text-xs font-medium" role="tablist">
          {TABS.map((t) => {
            const n = birthdays.filter((b) => b.days_left <= t.max).length;
            return (
              <button
                key={t.key}
                role="tab"
                aria-selected={tab === t.key}
                onClick={() => setTab(t.key)}
                className={cn("rounded-md px-2.5 py-1.5 transition-colors", tab === t.key ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800")}
              >
                {t.label} <span className="tabular text-slate-400">{n}</span>
              </button>
            );
          })}
        </div>
      </CardHeader>
      <CardContent className="px-0 pb-2 md:px-0">
        {list.length ? (
          <ul className="max-h-[420px] divide-y overflow-y-auto">
            {list.map((b) => (
              <li key={b.id} className={cn("flex items-center gap-3 px-4 py-2.5 md:px-5", b.days_left === 0 && "bg-pink-50/60")}>
                <span
                  className={cn(
                    "flex h-10 w-10 shrink-0 flex-col items-center justify-center rounded-xl text-center leading-none",
                    b.days_left === 0 ? "bg-pink-500 text-white" : "bg-pink-50 text-pink-700",
                  )}
                >
                  <span className="tabular text-sm font-semibold">{b.next_birthday.slice(8, 10)}</span>
                  <span className="text-[9px] font-semibold uppercase">
                    {new Intl.DateTimeFormat("en-IN", { month: "short", timeZone: "UTC" }).format(new Date(`${b.next_birthday}T00:00:00Z`))}
                  </span>
                </span>
                <Link href={`/customers/${b.id}`} className="min-w-0 flex-1 hover:underline">
                  <p className="truncate text-sm font-medium">{b.full_name}</p>
                  <p className="text-xs text-muted-foreground">
                    {b.days_left === 0 ? (
                      <span className="inline-flex items-center gap-1 font-semibold text-pink-600">
                        <PartyPopper className="h-3 w-3" /> Today
                      </span>
                    ) : (
                      `${when(b.days_left)} · ${weekday(b.next_birthday)}`
                    )}{" "}
                    · Born {formatDate(b.date_of_birth)}
                  </p>
                </Link>
                <span className="shrink-0 text-right">
                  <span className="tabular block text-sm font-semibold text-slate-900">{b.turning} yrs</span>
                  <span className="block text-[11px] text-muted-foreground">turning</span>
                </span>
                {b.mobile_number ? (
                  <button
                    type="button"
                    onClick={() => send((l) => birthdayMessage(kit.templates, l, b.full_name, b.turning), b.mobile_number, b.full_name)}
                    title={`Send birthday wish to ${b.mobile_number}`}
                    aria-label={`Send birthday wish to ${b.full_name}`}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700 ring-1 ring-emerald-100 transition-colors hover:bg-emerald-100"
                  >
                    <MessageCircle className="h-4 w-4" />
                  </button>
                ) : (
                  <span className="h-9 w-9 shrink-0" title="No mobile number" />
                )}
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState
            icon={Cake}
            title={tab === "today" ? "No birthdays today" : "No birthdays in this period"}
            description="Customers with a date of birth appear here before their birthday."
          />
        )}
      </CardContent>
    </Card>
  );
}
