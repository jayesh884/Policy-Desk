/**
 * LIC plan number → plan name, compiled from LIC's current and withdrawn plan lists
 * (supplied by the agent). Plan numbers repeat across versions (e.g. 836 → 936 → 736 for
 * Jeevan Labh); the exact UIN on the policy bond is what identifies a version.
 * Unknown numbers return null so the UI can hide the field.
 */
export type PlanKind = "endowment" | "money-back" | "pension" | "term" | "micro" | "ulip" | "whole-life";

interface PlanInfo {
  name: string;
  kind: PlanKind;
}

const P = (name: string, kind: PlanKind): PlanInfo => ({ name, kind });

const PLANS: Record<string, PlanInfo> = {
  // Endowment
  "717": P("Single Premium Endowment", "endowment"),
  "817": P("Single Premium Endowment", "endowment"),
  "917": P("Single Premium Endowment", "endowment"),
  "714": P("New Endowment Plan", "endowment"),
  "814": P("New Endowment Plan", "endowment"),
  "914": P("New Endowment Plan", "endowment"),
  "715": P("New Jeevan Anand", "endowment"),
  "815": P("New Jeevan Anand", "endowment"),
  "915": P("New Jeevan Anand", "endowment"),
  "733": P("Jeevan Lakshya", "endowment"),
  "833": P("Jeevan Lakshya", "endowment"),
  "933": P("Jeevan Lakshya", "endowment"),
  "736": P("Jeevan Labh", "endowment"),
  "836": P("Jeevan Labh", "endowment"),
  "936": P("Jeevan Labh", "endowment"),
  "745": P("Jeevan Umang", "whole-life"),
  "845": P("Jeevan Umang", "whole-life"),
  "945": P("Jeevan Umang", "whole-life"),
  "771": P("Jeevan Utsav", "whole-life"),
  "871": P("Jeevan Utsav", "whole-life"),
  "735": P("New Endowment Plus", "ulip"),
  "835": P("New Endowment Plus", "ulip"),
  "935": P("New Endowment Plus", "ulip"),
  "716": P("New Bima Bachat", "endowment"),
  "816": P("New Bima Bachat", "endowment"),
  "916": P("New Bima Bachat", "endowment"),
  "748": P("Bima Shree", "money-back"),
  "848": P("Bima Shree", "money-back"),
  "948": P("Bima Shree", "money-back"),
  "747": P("Jeevan Shiromani", "money-back"),
  "847": P("Jeevan Shiromani", "money-back"),
  "947": P("Jeevan Shiromani", "money-back"),
  "774": P("Amritbaal", "endowment"),
  "760": P("Bima Jyoti", "endowment"),
  "860": P("Bima Jyoti", "endowment"),
  "890": P("New Bima Jyoti", "endowment"),
  "911": P("Nav Jeevan Shree – Single Premium", "endowment"),
  "912": P("Nav Jeevan Shree", "endowment"),
  // Money-back
  "720": P("New Money Back – 20 Years", "money-back"),
  "820": P("New Money Back – 20 Years", "money-back"),
  "920": P("New Money Back – 20 Years", "money-back"),
  "721": P("New Money Back – 25 Years", "money-back"),
  "821": P("New Money Back – 25 Years", "money-back"),
  "921": P("New Money Back – 25 Years", "money-back"),
  "732": P("New Children's Money Back", "money-back"),
  "832": P("New Children's Money Back", "money-back"),
  "932": P("New Children's Money Back", "money-back"),
  "734": P("Jeevan Tarun", "money-back"),
  "834": P("Jeevan Tarun", "money-back"),
  "934": P("Jeevan Tarun", "money-back"),
  // Pension / annuity
  "189": P("Jeevan Akshay-VI", "pension"),
  "857": P("Jeevan Akshay-VII", "pension"),
  "850": P("Jeevan Shanti", "pension"),
  "858": P("New Jeevan Shanti", "pension"),
  "758": P("New Jeevan Shanti", "pension"),
  "862": P("Saral Pension", "pension"),
  "867": P("New Pension Plus", "pension"),
  // Term
  "854": P("Tech Term", "term"),
  "954": P("New Tech Term", "term"),
  "855": P("Jeevan Amar", "term"),
  "955": P("New Jeevan Amar", "term"),
  "876": P("Digi Term", "term"),
  "875": P("Yuva Term", "term"),
  "822": P("Anmol Jeevan II", "term"),
  "823": P("Amulya Jeevan II", "term"),
  "825": P("e-Term", "term"),
  "827": P("Jeevan Rakshak", "endowment"),
  // Micro-insurance & ULIP
  "851": P("Micro Bachat", "micro"),
  "951": P("Micro Bachat", "micro"),
  "812": P("New Jeevan Nidhi", "pension"),
  "818": P("New Jeevan Nidhi", "pension"),
  "849": P("Nivesh Plus", "ulip"),
  "852": P("SIIP", "ulip"),
  "873": P("Index Plus", "ulip"),
  // Older plans still found in customer records
  "165": P("Jeevan Saral", "endowment"),
  "149": P("Jeevan Anand", "endowment"),
  "162": P("Jeevan Shree-I", "endowment"),
  "106": P("Jeevan Surabhi – 15 Years", "money-back"),
  "107": P("Jeevan Surabhi – 20 Years", "money-back"),
  "108": P("Jeevan Surabhi – 25 Years", "money-back"),
  "179": P("New Bima Gold", "money-back"),
  "178": P("Jeevan Tarang", "whole-life"),
  "182": P("Jeevan Madhur", "micro"),
  "186": P("Jeevan Amrit", "endowment"),
  "807": P("Jeevan Ankur", "endowment"),
  "810": P("Jeevan Deep", "endowment"),
  "813": P("Jeevan Sugam", "endowment"),
  "838": P("Jeevan Pragati", "endowment"),
  "837": P("Jeevan Shikhar", "endowment"),
  "831": P("Jeevan Sangam", "endowment"),
  "841": P("Bima Diamond", "money-back"),
  "846": P("Jeevan Utkarsh", "endowment"),
};

/** Plan number from the stored plan number or the "834/24/19" Plan/T/PT text. */
export function planNumberOf(p: { plan_number?: string | null; plan_term_premium_term?: string | null }): string | null {
  const raw = p.plan_number ?? p.plan_term_premium_term?.split(/[/-]/)[0] ?? null;
  const n = raw?.trim().replace(/^0+/, "");
  return n && /^\d{1,4}$/.test(n) ? n : null;
}

export function planInfo(p: { plan_number?: string | null; plan_term_premium_term?: string | null }): PlanInfo | null {
  const n = planNumberOf(p);
  return n ? PLANS[n] ?? null : null;
}

/** "Jeevan Labh" or null when the plan number is not in the list. */
export function planName(p: { plan_number?: string | null; plan_term_premium_term?: string | null }): string | null {
  return planInfo(p)?.name ?? null;
}

/** Plan choices for a new proposal: each plan name once (latest 7xx series number when known), A–Z. */
export function planChoices(): { name: string; no: string }[] {
  const pick = new Map<string, string>();
  for (const [no, p] of Object.entries(PLANS)) {
    const cur = pick.get(p.name);
    if (!cur || (no.startsWith("7") && !cur.startsWith("7"))) pick.set(p.name, no);
  }
  return [...pick].map(([name, no]) => ({ name, no })).sort((a, b) => a.name.localeCompare(b.name));
}
