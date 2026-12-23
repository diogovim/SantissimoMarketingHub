// DEVELOPMENT ONLY: clearly fictitious departments so the form can be tried locally.
import { connect } from "./_db.mjs";
const { sql, local } = connect();
if (process.env.NODE_ENV === "production" || (!local && !process.argv.includes("--este-banco-e-de-desenvolvimento"))) {
  console.error("Recusado. Use só em banco de desenvolvimento (flag --este-banco-e-de-desenvolvimento)."); process.exit(1);
}
for (const n of ["[DEMO] Setor A", "[DEMO] Setor B"]) await sql`insert into departments (name) values (${n}) on conflict (name) do nothing`;
console.log("Setores de demonstração criados (prefixo [DEMO]).");
await sql.end();
