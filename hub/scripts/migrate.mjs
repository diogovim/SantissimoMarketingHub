// Applies supabase/migrations/*.sql once each, inside a transaction.
import { readdirSync, readFileSync } from "node:fs";
import { connect } from "./_db.mjs";
const { sql } = connect();
await sql.unsafe("create schema if not exists app_meta; create table if not exists app_meta.migrations (name text primary key, applied_at timestamptz not null default now())");
const done = new Set((await sql`select name from app_meta.migrations`).map((r) => r.name));
for (const name of readdirSync("supabase/migrations").filter((f) => f.endsWith(".sql")).sort()) {
  if (done.has(name)) continue;
  await sql.begin(async (tx) => {
    await tx.unsafe(readFileSync(`supabase/migrations/${name}`, "utf8"));
    await tx`insert into app_meta.migrations (name) values (${name})`;
  });
  console.log("aplicada:", name);
}
console.log("Banco atualizado.");
await sql.end();
