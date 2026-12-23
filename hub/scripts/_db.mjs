import { existsSync } from "node:fs";
import postgres from "postgres";
for (const f of [".env.local", ".env"]) if (existsSync(f)) process.loadEnvFile(f);
export function connect() {
  const url = process.env.DATABASE_URL;
  if (!url) { console.error("Defina DATABASE_URL em .env.local"); process.exit(1); }
  const local = /@(localhost|127\.0\.0\.1)[:/]/.test(url);
  return { local, sql: postgres(url, { max: 1, prepare: false, ssl: local ? false : "require", onnotice: () => {} }) };
}
