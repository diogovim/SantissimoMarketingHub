import "server-only";

const REQUIRED = ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "SUPABASE_SECRET_KEY",
  "DATABASE_URL", "RATE_LIMIT_SALT"] as const;

export const missingEnv = () => REQUIRED.filter((k) => !process.env[k]);
export const isConfigured = () => missingEnv().length === 0;

export function env(key: (typeof REQUIRED)[number]): string {
  const v = process.env[key];
  if (!v) throw new Error(`Configuração pendente: defina ${key} (veja .env.example).`);
  return v;
}
export const siteUrl = () => (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");
