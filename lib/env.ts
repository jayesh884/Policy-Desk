import "server-only";

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable ${name}. See .env.example.`);
  return value;
}

export const env = {
  get supabaseUrl() {
    return required("NEXT_PUBLIC_SUPABASE_URL");
  },
  /** Anon key or the newer publishable key (sb_publishable_...). */
  get supabaseAnonKey() {
    const v = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    if (!v) throw new Error("Missing NEXT_PUBLIC_SUPABASE_ANON_KEY (or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY). See .env.example.");
    return v;
  },
  get supabaseServiceRoleKey() {
    return required("SUPABASE_SERVICE_ROLE_KEY");
  },
  get otpSecret() {
    const v = required("CUSTOMER_OTP_SECRET");
    if (v.length < 32) throw new Error("CUSTOMER_OTP_SECRET must be at least 32 characters.");
    return v;
  },
  get smtp() {
    return {
      host: required("SMTP_HOST"),
      port: Number(process.env.SMTP_PORT ?? 587),
      secure: (process.env.SMTP_SECURE ?? "false") === "true",
      user: required("SMTP_USER"),
      password: required("SMTP_PASSWORD"),
      from: required("SMTP_FROM"),
    };
  },
  get agentDisplayName() {
    return process.env.NEXT_PUBLIC_AGENT_DISPLAY_NAME ?? "LIC Agent";
  },
  isProduction: process.env.NODE_ENV === "production",
};
