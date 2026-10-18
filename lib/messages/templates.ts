import { AGENT, formatPhone } from "@/lib/agent-profile";
import { formatDate, formatINR, formatMonth } from "@/lib/utils/format";
import { dueDateFromFup } from "@/lib/utils/normalize";
import { PORTAL_DICT, type Lang } from "@/lib/i18n/portal";

/*
 * WhatsApp message templates (English / Hindi / Gujarati). The agent edits them on the
 * "WhatsApp messages" page; edits are stored in message_templates and override these defaults.
 * Placeholders in {curly braces} are filled per customer. A line that contains only a
 * placeholder with no value (e.g. {followup} on a first reminder) is left out.
 */

export const MSG_LANGS: { code: Lang; label: string }[] = [
  { code: "en", label: "English" },
  { code: "hi", label: "हिन्दी" },
  { code: "gu", label: "ગુજરાતી" },
];

export type TemplateKind = "premium_due" | "premium_overdue" | "followup" | "birthday" | "survival_benefit" | "maturity";
/** One image per reminder type (premium due and overdue share one). */
export type ImageKind = "premium" | "birthday" | "survival_benefit" | "maturity";

export const TEMPLATE_INFO: Record<TemplateKind, { label: string; hint: string; image: ImageKind | null; placeholders: string[] }> = {
  premium_due: {
    label: "Premium due",
    hint: "Reminders page — premium due this month or later",
    image: "premium",
    placeholders: ["name", "policy_no", "premium", "mode", "due_date", "fup", "total_due", "followup", "signature"],
  },
  premium_overdue: {
    label: "Premium overdue",
    hint: "Reminders page — F.U.P. month already passed",
    image: "premium",
    placeholders: ["name", "policy_no", "premium", "mode", "due_date", "fup", "total_due", "followup", "signature"],
  },
  followup: { label: "Follow-up line", hint: "Put into {followup} from the 2nd reminder of the same F.U.P. on", image: null, placeholders: [] },
  birthday: { label: "Birthday wish", hint: "Dashboard — upcoming birthdays", image: "birthday", placeholders: ["name", "turning", "turning_ordinal", "signature"] },
  survival_benefit: {
    label: "Survival benefit",
    hint: "Benefits & Maturity page — SB installment",
    image: "survival_benefit",
    placeholders: ["name", "policy_no", "date", "amount", "amount_line", "signature"],
  },
  maturity: { label: "Maturity", hint: "Benefits & Maturity page — maturity", image: "maturity", placeholders: ["name", "policy_no", "date", "amount", "amount_line", "signature"] },
};
export const TEMPLATE_KINDS = Object.keys(TEMPLATE_INFO) as TemplateKind[];
export const IMAGE_INFO: Record<ImageKind, string> = {
  premium: "Premium reminder",
  birthday: "Birthday wish",
  survival_benefit: "Survival benefit",
  maturity: "Maturity",
};
export const IMAGE_KINDS = Object.keys(IMAGE_INFO) as ImageKind[];

export const PLACEHOLDER_HELP: Record<string, string> = {
  name: "Customer / policyholder name",
  policy_no: "Policy number",
  premium: "Installment premium (₹)",
  mode: "Payment mode (in the message language)",
  due_date: "Due date (dd/mm/yyyy)",
  fup: "F.U.P. month (mm/yyyy)",
  total_due: "Line with total arrears when more than one installment is due",
  followup: "Follow-up line (only from the 2nd reminder)",
  turning: "New age (number)",
  turning_ordinal: "New age as 45th, 46th … (English)",
  date: "Benefit / maturity date",
  amount: "Amount (₹), if known",
  amount_line: "Line with the amount, left out when unknown",
  signature: "Your name, designation, phones and email",
};

export const DEFAULT_TEMPLATES: Record<TemplateKind, Record<Lang, string>> = {
  premium_due: {
    en: `Namaste {name} ji 🙏

{followup}
This is a friendly reminder that your LIC premium is due.

*Policy No:* {policy_no}
*Premium:* {premium} ({mode})
*Due date:* {due_date} (F.U.P. {fup})
{total_due}

You can pay at any LIC branch, online at licindia.in, or contact me and I will help you.
If already paid, please ignore this message. Thank you!
{signature}`,
    hi: `नमस्ते {name} जी 🙏

{followup}
यह एक विनम्र स्मरण है कि आपकी LIC पॉलिसी का प्रीमियम देय है।

*पॉलिसी नं:* {policy_no}
*प्रीमियम:* {premium} ({mode})
*देय तिथि:* {due_date} (F.U.P. {fup})
{total_due}

आप किसी भी LIC शाखा में, licindia.in पर ऑनलाइन, या मुझसे संपर्क करके भुगतान कर सकते हैं।
यदि आपने भुगतान कर दिया है, तो कृपया इस संदेश को अनदेखा करें। धन्यवाद!
{signature}`,
    gu: `નમસ્તે {name} જી 🙏

{followup}
આ એક નમ્ર યાદી છે કે આપની LIC પૉલિસીનું પ્રીમિયમ ભરવાનું થયું છે.

*પૉલિસી નં:* {policy_no}
*પ્રીમિયમ:* {premium} ({mode})
*ભરવાની તારીખ:* {due_date} (F.U.P. {fup})
{total_due}

આપ કોઈપણ LIC શાખામાં, licindia.in પર ઓનલાઇન અથવા મારો સંપર્ક કરીને પ્રીમિયમ ભરી શકો છો.
જો આપે પ્રીમિયમ ભરી દીધું હોય તો આ સંદેશને અવગણશો. આભાર!
{signature}`,
  },
  premium_overdue: {
    en: `Namaste {name} ji 🙏

{followup}
Your LIC premium is *overdue*. Please pay it at the earliest to keep your policy active and avoid late fees.

*Policy No:* {policy_no}
*Premium:* {premium} ({mode})
*Due date:* {due_date} (F.U.P. {fup})
{total_due}

You can pay at any LIC branch, online at licindia.in, or contact me and I will help you.
If already paid, please ignore this message. Thank you!
{signature}`,
    hi: `नमस्ते {name} जी 🙏

{followup}
आपकी LIC पॉलिसी का प्रीमियम *बकाया* है। पॉलिसी चालू रखने और लेट फीस से बचने के लिए कृपया जल्द से जल्द भुगतान करें।

*पॉलिसी नं:* {policy_no}
*प्रीमियम:* {premium} ({mode})
*देय तिथि:* {due_date} (F.U.P. {fup})
{total_due}

आप किसी भी LIC शाखा में, licindia.in पर ऑनलाइन, या मुझसे संपर्क करके भुगतान कर सकते हैं।
यदि आपने भुगतान कर दिया है, तो कृपया इस संदेश को अनदेखा करें। धन्यवाद!
{signature}`,
    gu: `નમસ્તે {name} જી 🙏

{followup}
આપની LIC પૉલિસીનું પ્રીમિયમ *બાકી* છે. પૉલિસી ચાલુ રાખવા અને લેટ ફીથી બચવા કૃપા કરીને વહેલી તકે ભરી દેશો.

*પૉલિસી નં:* {policy_no}
*પ્રીમિયમ:* {premium} ({mode})
*ભરવાની તારીખ:* {due_date} (F.U.P. {fup})
{total_due}

આપ કોઈપણ LIC શાખામાં, licindia.in પર ઓનલાઇન અથવા મારો સંપર્ક કરીને પ્રીમિયમ ભરી શકો છો.
જો આપે પ્રીમિયમ ભરી દીધું હોય તો આ સંદેશને અવગણશો. આભાર!
{signature}`,
  },
  followup: {
    en: "This is a gentle follow-up on my earlier message.",
    hi: "यह मेरे पिछले संदेश का एक विनम्र स्मरण है।",
    gu: "આ મારા અગાઉના સંદેશનું નમ્ર સ્મરણ છે.",
  },
  birthday: {
    en: `Happy Birthday {name} ji! 🎂🎉

Wishing you a very happy {turning_ordinal} birthday and a year full of good health, happiness and prosperity.
Thank you for trusting me with your family's protection. 🙏
{signature}`,
    hi: `जन्मदिन की हार्दिक शुभकामनाएँ {name} जी! 🎂🎉

आपके {turning}वें जन्मदिन पर उत्तम स्वास्थ्य, खुशियाँ और समृद्धि की ढेरों शुभकामनाएँ।
अपने परिवार की सुरक्षा के लिए मुझ पर भरोसा करने के लिए धन्यवाद। 🙏
{signature}`,
    gu: `જન્મદિવસની હાર્દિક શુભેચ્છા {name} જી! 🎂🎉

આપના {turning}મા જન્મદિવસે ઉત્તમ સ્વાસ્થ્ય, સુખ અને સમૃદ્ધિની શુભકામના.
પરિવારની સુરક્ષા માટે મારા પર વિશ્વાસ રાખવા બદલ આભાર. 🙏
{signature}`,
  },
  survival_benefit: {
    en: `Namaste {name} ji 🙏

Good news! The survival benefit on your LIC policy *{policy_no}* is due on *{date}*.
{amount_line}
Please keep your bank account (NEFT) and KYC details updated with LIC so the payment reaches you on time. I will help you with any documents needed.
{signature}`,
    hi: `नमस्ते {name} जी 🙏

खुशखबरी! आपकी LIC पॉलिसी *{policy_no}* का सर्वाइवल बेनिफिट (मनी-बैक) *{date}* को देय है।
{amount_line}
कृपया LIC में अपना बैंक खाता (NEFT) और KYC अपडेट रखें ताकि भुगतान समय पर मिले। किसी भी दस्तावेज़ के लिए मैं आपकी मदद करूँगा।
{signature}`,
    gu: `નમસ્તે {name} જી 🙏

ખુશખબર! આપની LIC પૉલિસી *{policy_no}* નો સર્વાઇવલ બેનિફિટ (મની-બેક) *{date}* ના રોજ મળવાપાત્ર છે.
{amount_line}
કૃપા કરીને LIC માં આપનું બેંક ખાતું (NEFT) અને KYC અપડેટ રાખશો જેથી રકમ સમયસર મળે. કોઈપણ દસ્તાવેજ માટે હું મદદ કરીશ.
{signature}`,
  },
  maturity: {
    en: `Namaste {name} ji 🙏

Good news! Your LIC policy *{policy_no}* matures on *{date}*.
{amount_line}
Please keep your bank account (NEFT) and KYC details updated with LIC so the maturity amount reaches you on time. I will help you with the claim documents.
{signature}`,
    hi: `नमस्ते {name} जी 🙏

खुशखबरी! आपकी LIC पॉलिसी *{policy_no}* *{date}* को परिपक्व (मैच्योर) हो रही है।
{amount_line}
कृपया LIC में अपना बैंक खाता (NEFT) और KYC अपडेट रखें ताकि परिपक्वता राशि समय पर मिले। क्लेम के दस्तावेज़ों में मैं आपकी मदद करूँगा।
{signature}`,
    gu: `નમસ્તે {name} જી 🙏

ખુશખબર! આપની LIC પૉલિસી *{policy_no}* *{date}* ના રોજ પાકે (મેચ્યોર) છે.
{amount_line}
કૃપા કરીને LIC માં આપનું બેંક ખાતું (NEFT) અને KYC અપડેટ રાખશો જેથી પાકતી રકમ સમયસર મળે. ક્લેમના દસ્તાવેજોમાં હું મદદ કરીશ.
{signature}`,
  },
};

/** Templates in use: defaults with the agent's saved edits on top. */
export type TemplateSet = Record<TemplateKind, Record<Lang, string>>;
export interface MessageImage {
  url: string;
  /** Write the customer's name and key details on the image. */
  overlay: boolean;
}
export interface MessageKit {
  templates: TemplateSet;
  images: Partial<Record<ImageKind, MessageImage>>;
}

const SIGNATURE = [`— *${AGENT.name}*, ${AGENT.designation}`, AGENT.phones.map(formatPhone).join(" / "), AGENT.email].join("\n");

const LABELS: Record<Lang, { totalDue: (n: number, amt: string) => string; amount: (amt: string) => string; policy: string; due: string; on: string }> = {
  en: { totalDue: (n, a) => `*Total due:* ${n} installments · ${a}`, amount: (a) => `*Amount (approx.):* ${a}`, policy: "Policy", due: "Due", on: "on" },
  hi: { totalDue: (n, a) => `*कुल बकाया:* ${n} किस्तें · ${a}`, amount: (a) => `*राशि (लगभग):* ${a}`, policy: "पॉलिसी", due: "देय", on: "" },
  gu: { totalDue: (n, a) => `*કુલ બાકી:* ${n} હપ્તા · ${a}`, amount: (a) => `*રકમ (અંદાજે):* ${a}`, policy: "પૉલિસી", due: "ભરવાની તારીખ", on: "" },
};

function ordinal(n: number): string {
  const t = n % 100;
  if (t >= 11 && t <= 13) return `${n}th`;
  return `${n}${["th", "st", "nd", "rd"][n % 10] ?? "th"}`;
}

/** Fills {placeholders}; drops lines that were only an empty placeholder. */
export function fillTemplate(body: string, vars: Record<string, string>): string {
  return body
    .split("\n")
    .filter((line) => {
      const only = /^\s*\{(\w+)\}\s*$/.exec(line);
      return !only || (vars[only[1]] ?? "").trim() !== "";
    })
    .map((line) => line.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? vars[k] : m)))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

const modeIn = (lang: Lang, m: string | null) => (m ? (lang === "en" ? m : (PORTAL_DICT[lang].modes as Record<string, string>)[m] ?? m) : "—");

export interface ReminderPolicy {
  policy_number: string;
  policyholder_name: string;
  premium_amount: number | null;
  payment_mode: string | null;
  date_of_commencement: string | null;
  first_unpaid_premium: string | null;
  due_list_installments?: number | null;
  due_list_total_premium?: number | null;
}

/** A composed message: WhatsApp text, plus short lines to write on the image. */
export interface Composed {
  text: string;
  image: ImageKind | null;
  overlay: string[];
}

export function premiumMessage(set: TemplateSet, lang: Lang, p: ReminderPolicy, currentMonth: string, nth = 1): Composed {
  const overdue = !!p.first_unpaid_premium && p.first_unpaid_premium < currentMonth;
  const due = dueDateFromFup(p.first_unpaid_premium, p.date_of_commencement);
  const L = LABELS[lang];
  const text = fillTemplate(set[overdue ? "premium_overdue" : "premium_due"][lang], {
    name: p.policyholder_name,
    policy_no: p.policy_number,
    premium: formatINR(p.premium_amount),
    mode: modeIn(lang, p.payment_mode),
    due_date: formatDate(due),
    fup: formatMonth(p.first_unpaid_premium),
    total_due: p.due_list_installments && p.due_list_installments > 1 ? L.totalDue(p.due_list_installments, formatINR(p.due_list_total_premium ?? null)) : "",
    followup: nth > 1 ? set.followup[lang] : "",
    signature: SIGNATURE,
  });
  return { text, image: "premium", overlay: [p.policyholder_name, `${L.policy} ${p.policy_number}  ·  ${L.due} ${formatDate(due)}  ·  ${formatINR(p.premium_amount)}`] };
}

export function birthdayMessage(set: TemplateSet, lang: Lang, name: string, turning: number): Composed {
  const text = fillTemplate(set.birthday[lang], { name, turning: String(turning), turning_ordinal: ordinal(turning), signature: SIGNATURE });
  return { text, image: "birthday", overlay: [name] };
}

export function benefitMessage(
  set: TemplateSet,
  lang: Lang,
  b: { kind: "sb" | "maturity"; name: string; policy_number: string; date: string; amount: number | null },
): Composed {
  const kind = b.kind === "sb" ? "survival_benefit" : "maturity";
  const amt = b.amount !== null && b.amount > 0 ? formatINR(b.amount, true) : "";
  const L = LABELS[lang];
  const text = fillTemplate(set[kind][lang], {
    name: b.name,
    policy_no: b.policy_number,
    date: formatDate(b.date),
    amount: amt || "—",
    amount_line: amt ? L.amount(amt) : "",
    signature: SIGNATURE,
  });
  return { text, image: kind, overlay: [b.name, `${L.policy} ${b.policy_number}  ·  ${formatDate(b.date)}${amt ? `  ·  ${amt}` : ""}`] };
}

/** Sample customer for the template editor preview. */
export const SAMPLE = {
  premium: { policy_number: "874865691", policyholder_name: "Rajesh Sharma", premium_amount: 4240, payment_mode: "Half-Yearly", date_of_commencement: "2013-12-06", first_unpaid_premium: "2026-12-01", due_list_installments: 1, due_list_total_premium: 4240 } as ReminderPolicy,
  birthday: { name: "Rajesh Sharma", turning: 58 },
  benefit: { name: "Rajesh Sharma", policy_number: "874865691", date: "2027-02-28", amount: 451000 },
};
