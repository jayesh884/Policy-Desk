/**
 * The agent's public profile — used on the portfolio site, PDF exports and
 * WhatsApp share text. Edit here to update everywhere.
 */
export const AGENT = {
  name: "Jayesh Sharma",
  designation: "Financial Advisor",
  phones: ["9227101221", "9328711806"],
  email: "jayeshsharma884@gmail.com",
  city: "Vadodara, Gujarat",
  yearsExperience: 6,
  stats: {
    lifeCustomers: 1100,
    mediclaimCustomers: 150,
    generalCustomers: 250,
  },
} as const;

/** Insurance companies the advisor places policies with (logos in public/insurers). */
export const INSURERS = [
  { slug: "lic", name: "LIC of India", category: "Life insurance", w: 324, h: 160, featured: true },
  { slug: "aditya-birla", name: "Aditya Birla", category: "Health insurance", w: 560, h: 131, featured: true },
  { slug: "reliance-life", name: "Reliance Life", category: "Life insurance", w: 560, h: 148 },
  { slug: "digit", name: "Digit Insurance", category: "General & vehicle", w: 324, h: 160 },
  { slug: "united-india", name: "United India", category: "General & vehicle", w: 210, h: 160 },
  { slug: "chola-ms", name: "Chola MS", category: "General & vehicle", w: 560, h: 129 },
  { slug: "future-generali", name: "Future Generali", category: "General & vehicle", w: 501, h: 160 },
  { slug: "national-insurance", name: "National Insurance", category: "General & vehicle", w: 414, h: 160 },
] as const;

export const AGENT_CONTACT_LINE = `${AGENT.name} · ${AGENT.designation} · ${AGENT.phones.join(" / ")} · ${AGENT.email}`;

export function formatPhone(p: string) {
  return `+91 ${p.slice(0, 5)} ${p.slice(5)}`;
}
