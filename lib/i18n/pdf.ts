import { PORTAL_DICT, toLang, type Lang } from "./portal";

/** Labels for the PDF documents (statement, family statement, policy list) in English, Hindi, Gujarati. */
const en = {
  statement: "POLICY STATEMENT",
  familyStatement: "FAMILY POLICY STATEMENT",
  generated: (at: string) => `Generated ${at}`,
  dob: "Date of birth",
  mobile: "Mobile",
  email: "Email",
  address: "Address",
  policies: "Policies",
  policiesN: (n: number) => `Policies (${n})`,
  totalSA: "Total sum assured",
  yearlyPremium: "Yearly premium",
  nextDueDate: "Next due date",
  policyNo: (n: string) => `Policy No. ${n}`,
  policyholder: "Policyholder",
  mode: "Mode",
  planTermPpt: "Plan / Term / PPT",
  premium: "Premium",
  doc: "Date of commencement",
  sumAssured: "Sum assured",
  fup: "F.U.P.",
  maturityDate: "Maturity date",
  nominee: "Nominee",
  matured: "Matured",
  noPremiumDue: "No premium due",
  page: (i: number, n: number) => `Page ${i} of ${n}`,
  disclaimer: "Compiled from LIC / insurer documents for information. Not an official insurer document.",
  // family
  familyHead: "Family head",
  members: "Members",
  member: "Member",
  memberPolicies: (name: string, n: number) => `${name} · ${n} ${n === 1 ? "policy" : "policies"}`,
  // list
  listTitle: { master: "Policy Master", selected: "Selected policies" },
  ticked: "Ticked on the Policy Master",
  listSummary: (filter: string, n: number, sa: string, prem: string) =>
    `${filter}  ·  ${n} ${n === 1 ? "policy" : "policies"}  ·  Sum assured ${sa}  ·  Installment premium ${prem}`,
  col: {
    no: "#",
    policyNo: "Policy No.",
    holder: "Policyholder",
    mobile: "Mobile",
    plan: "Plan/T/PT",
    doc: "D.O.C.",
    mode: "Mode",
    premium: "Premium",
    sa: "Sum assured",
    fup: "F.U.P.",
    nextDue: "Next due",
    status: "Status",
    maturity: "Maturity",
    agency: "Agency",
  },
};
export type PdfDict = typeof en;

const hi: PdfDict = {
  statement: "पॉलिसी विवरण",
  familyStatement: "परिवार पॉलिसी विवरण",
  generated: (at) => `बनाया गया ${at}`,
  dob: "जन्म तिथि",
  mobile: "मोबाइल",
  email: "ईमेल",
  address: "पता",
  policies: "पॉलिसी",
  policiesN: (n) => `पॉलिसी (${n})`,
  totalSA: "कुल बीमा राशि",
  yearlyPremium: "वार्षिक प्रीमियम",
  nextDueDate: "अगली देय तिथि",
  policyNo: (n) => `पॉलिसी नं. ${n}`,
  policyholder: "पॉलिसीधारक",
  mode: "भुगतान प्रकार",
  planTermPpt: "प्लान / अवधि / प्रीमियम अवधि",
  premium: "प्रीमियम",
  doc: "प्रारंभ तिथि",
  sumAssured: "बीमा राशि",
  fup: "अगली किस्त (F.U.P.)",
  maturityDate: "परिपक्वता तिथि",
  nominee: "नॉमिनी",
  matured: "परिपक्व",
  noPremiumDue: "कोई प्रीमियम बाकी नहीं",
  page: (i, n) => `पृष्ठ ${i} / ${n}`,
  disclaimer: "LIC / बीमा कंपनी के दस्तावेज़ों से जानकारी हेतु तैयार। यह बीमा कंपनी का आधिकारिक दस्तावेज़ नहीं है।",
  familyHead: "परिवार प्रमुख",
  members: "सदस्य",
  member: "सदस्य",
  memberPolicies: (name, n) => `${name} · ${n} पॉलिसी`,
  listTitle: { master: "पॉलिसी सूची", selected: "चुनी हुई पॉलिसी" },
  ticked: "पॉलिसी सूची में चुनी गई",
  listSummary: (filter, n, sa, prem) => `${filter}  ·  ${n} पॉलिसी  ·  बीमा राशि ${sa}  ·  किस्त प्रीमियम ${prem}`,
  col: {
    no: "#",
    policyNo: "पॉलिसी नं.",
    holder: "पॉलिसीधारक",
    mobile: "मोबाइल",
    plan: "प्लान/अवधि",
    doc: "प्रारंभ",
    mode: "प्रकार",
    premium: "प्रीमियम",
    sa: "बीमा राशि",
    fup: "F.U.P.",
    nextDue: "अगली देय",
    status: "स्थिति",
    maturity: "परिपक्वता",
    agency: "एजेंसी",
  },
};

const gu: PdfDict = {
  statement: "પૉલિસી વિગત",
  familyStatement: "પરિવાર પૉલિસી વિગત",
  generated: (at) => `બનાવ્યું ${at}`,
  dob: "જન્મ તારીખ",
  mobile: "મોબાઇલ",
  email: "ઇમેઇલ",
  address: "સરનામું",
  policies: "પૉલિસી",
  policiesN: (n) => `પૉલિસી (${n})`,
  totalSA: "કુલ વીમા રકમ",
  yearlyPremium: "વાર્ષિક પ્રીમિયમ",
  nextDueDate: "આગામી ભરવાની તારીખ",
  policyNo: (n) => `પૉલિસી નં. ${n}`,
  policyholder: "પૉલિસીધારક",
  mode: "ભરવાનો પ્રકાર",
  planTermPpt: "પ્લાન / મુદત / પ્રીમિયમ મુદત",
  premium: "પ્રીમિયમ",
  doc: "શરૂઆતની તારીખ",
  sumAssured: "વીમા રકમ",
  fup: "આગામી હપ્તો (F.U.P.)",
  maturityDate: "પાકતી તારીખ",
  nominee: "નૉમિની",
  matured: "પાકેલ",
  noPremiumDue: "કોઈ પ્રીમિયમ બાકી નથી",
  page: (i, n) => `પાનું ${i} / ${n}`,
  disclaimer: "LIC / વીમા કંપનીના દસ્તાવેજોમાંથી માહિતી માટે તૈયાર. આ વીમા કંપનીનો સત્તાવાર દસ્તાવેજ નથી.",
  familyHead: "પરિવારના વડા",
  members: "સભ્યો",
  member: "સભ્ય",
  memberPolicies: (name, n) => `${name} · ${n} પૉલિસી`,
  listTitle: { master: "પૉલિસી યાદી", selected: "પસંદ કરેલી પૉલિસી" },
  ticked: "પૉલિસી યાદીમાં પસંદ કરેલી",
  listSummary: (filter, n, sa, prem) => `${filter}  ·  ${n} પૉલિસી  ·  વીમા રકમ ${sa}  ·  હપ્તા પ્રીમિયમ ${prem}`,
  col: {
    no: "#",
    policyNo: "પૉલિસી નં.",
    holder: "પૉલિસીધારક",
    mobile: "મોબાઇલ",
    plan: "પ્લાન/મુદત",
    doc: "શરૂઆત",
    mode: "પ્રકાર",
    premium: "પ્રીમિયમ",
    sa: "વીમા રકમ",
    fup: "F.U.P.",
    nextDue: "આગામી હપ્તો",
    status: "સ્થિતિ",
    maturity: "પાકતી તારીખ",
    agency: "એજન્સી",
  },
};

const DICT: Record<Lang, PdfDict> = { en, hi, gu };

export interface PdfLocale {
  lang: Lang;
  t: PdfDict;
  /** Payment mode in the chosen language. */
  mode: (m: string | null | undefined) => string;
  /** Status label (LIC rules / marked) in the chosen language. */
  status: (code: string, fallback: string) => string;
}

export function pdfLocale(lang: string | null | undefined): PdfLocale {
  const l = toLang(lang);
  const p = PORTAL_DICT[l];
  return {
    lang: l,
    t: DICT[l],
    mode: (m) => (m ? (l === "en" ? m : (p.modes as Record<string, string>)[m] ?? m) : "-"),
    status: (code, fallback) => (l === "en" ? fallback : (p.stLabel as Record<string, string>)[code] ?? fallback),
  };
}
