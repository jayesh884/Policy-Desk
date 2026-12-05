"use client";

import { useState } from "react";
import { Send } from "lucide-react";
import { Select } from "@/components/ui/select";

const NEEDS = ["Life insurance (LIC)", "Health / Mediclaim", "Vehicle insurance", "Existing policy help", "Other"];

/** Composes a WhatsApp message to the advisor — no server or email needed. */
export function CallbackForm({ phone }: { phone: string }) {
  const [name, setName] = useState("");
  const [mobile, setMobile] = useState("");
  const [need, setNeed] = useState(NEEDS[0]);
  const [note, setNote] = useState("");

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const text = [
      "Hello Jayesh ji, I would like a call back.",
      `Name: ${name.trim()}`,
      mobile.trim() ? `Mobile: ${mobile.trim()}` : "",
      `Interested in: ${need}`,
      note.trim() ? `Message: ${note.trim()}` : "",
    ]
      .filter(Boolean)
      .join("\n");
    window.open(`https://wa.me/91${phone}?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
  };

  const field =
    "h-12 w-full rounded-xl border border-stone-300 bg-white px-4 text-[15px] text-stone-900 outline-none transition-[border-color,box-shadow] placeholder:text-stone-400 focus:border-brand-500 focus:ring-4 focus:ring-brand-100";

  return (
    <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
      <label className="sm:col-span-1">
        <span className="mb-1.5 block text-sm font-medium text-stone-700">Your name</span>
        <input required value={name} onChange={(e) => setName(e.target.value)} className={field} placeholder="Full name" autoComplete="name" />
      </label>
      <label className="sm:col-span-1">
        <span className="mb-1.5 block text-sm font-medium text-stone-700">Mobile number</span>
        <input
          value={mobile}
          onChange={(e) => setMobile(e.target.value)}
          className={field}
          placeholder="10-digit mobile"
          inputMode="numeric"
          autoComplete="tel"
          pattern="[0-9+ ]{10,14}"
        />
      </label>
      <div className="sm:col-span-2">
        <span id="need-label" className="mb-1.5 block text-sm font-medium text-stone-700">
          I&apos;m interested in
        </span>
        <Select
          value={need}
          onValueChange={setNeed}
          options={NEEDS.map((n) => ({ value: n, label: n }))}
          ariaLabel="I am interested in"
          className="h-12 rounded-xl border-stone-300 px-4 text-[15px] font-normal text-stone-900 md:h-12"
        />
      </div>
      <label className="sm:col-span-2">
        <span className="mb-1.5 block text-sm font-medium text-stone-700">Message (optional)</span>
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          rows={3}
          className={`${field} h-auto py-3`}
          placeholder="Tell me briefly what you need"
        />
      </label>
      <button
        type="submit"
        className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-brand-800 px-6 font-medium text-white transition-[background-color,transform] hover:bg-brand-700 active:scale-[0.98] sm:col-span-2"
      >
        <Send className="h-4 w-4" /> Send on WhatsApp
      </button>
      <p className="text-xs text-stone-500 sm:col-span-2">Opens WhatsApp with your message ready to send. Your details are not stored on this website.</p>
    </form>
  );
}
