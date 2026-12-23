// First administrator: sends the Supabase invite e-mail and creates the profile.
// Uso: npm run admin:create -- pessoa@dominio.com "Nome Completo"
import { createClient } from "@supabase/supabase-js";
import { connect } from "./_db.mjs";
const [email, name] = process.argv.slice(2);
if (!email || !name) { console.error('Uso: npm run admin:create -- email "Nome Completo"'); process.exit(1); }
const { sql } = connect();
const { NEXT_PUBLIC_SUPABASE_URL: url, SUPABASE_SECRET_KEY: key, NEXT_PUBLIC_SITE_URL: site = "http://localhost:3000" } = process.env;
if (!url || !key) { console.error("Defina NEXT_PUBLIC_SUPABASE_URL e SUPABASE_SECRET_KEY"); process.exit(1); }
let [user] = await sql`select id from auth.users where email = ${email.toLowerCase()}`;
if (!user) {
  const admin = createClient(url, key, { auth: { persistSession: false } });
  const { data, error } = await admin.auth.admin.inviteUserByEmail(email, { redirectTo: `${site}/auth/confirm` });
  if (error) { console.error("Convite falhou:", error.message); process.exit(1); }
  user = data.user;
}
await sql`insert into profiles (id, full_name, role) values (${user.id}, ${name}, 'admin')
  on conflict (id) do update set role = 'admin', active = true, full_name = excluded.full_name`;
console.log("Administrador pronto:", email);
await sql.end();
