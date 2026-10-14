import { redirect } from "next/navigation";
import { Lock, ShieldCheck } from "lucide-react";
import { getCustomerSession } from "@/lib/auth/customer-session";
import { getPortalLang } from "@/lib/i18n/server";
import { AGENT, formatPhone } from "@/lib/agent-profile";
import { StartForm } from "./start-form";

export const metadata = { title: "Sign in" };

export default async function PortalStartPage() {
  if (await getCustomerSession()) redirect("/portal/policies");
  const { lang, t } = await getPortalLang();
  return (
    <div className="mx-auto max-w-md animate-slide-up">
      <div className="mb-6">
        <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-sky-500 shadow-lg shadow-indigo-500/25">
          <ShieldCheck className="h-5 w-5 text-white" />
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">{t.viewPolicies}</h1>
        <p className="mt-1 text-sm text-slate-500">{t.signInSubtitle}</p>
      </div>

      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_20px_50px_-20px_rgb(15_23_42/0.18)]">
        <StartForm lang={lang} />
      </div>

      <p className="mt-4 flex items-start gap-2 text-xs text-slate-500">
        <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-400" />
        <span>
          {t.cantSignIn(AGENT.name)}{" "}
          <a href={`tel:+91${AGENT.phones[0]}`} className="font-medium text-indigo-600">
            {formatPhone(AGENT.phones[0])}
          </a>
        </span>
      </p>
    </div>
  );
}
