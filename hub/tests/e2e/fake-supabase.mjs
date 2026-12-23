// TEST DOUBLE ONLY. Stands in for Supabase Auth and Storage so browser flows can run offline.
// It is NOT Supabase: passing here does not prove the real integration works.
import http from "node:http";
import { randomUUID, createHmac } from "node:crypto";
import postgres from "postgres";

const sql = postgres(process.env.DATABASE_URL, { onnotice: () => {} });
export const passwords = new Map();
const files = new Map(), sessions = new Map();
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const userOf = (u) => ({ id: u.id, email: u.email, aud: "authenticated", role: "authenticated", app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() });
function session(u) {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const body = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: u.id, exp, role: "authenticated", session_id: randomUUID() })}`;
  const access_token = `${body}.${createHmac("sha256", "test").update(body).digest("base64url")}`;
  sessions.set(access_token, u);
  return { access_token, token_type: "bearer", expires_in: 3600, expires_at: exp, refresh_token: randomUUID(), user: userOf(u) };
}

const server = http.createServer(async (req, res) => {
  const chunks = []; for await (const c of req) chunks.push(c);
  const raw = Buffer.concat(chunks);
  const url = new URL(req.url, "http://x"), path = decodeURIComponent(url.pathname);
  const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
  const send = (code, data, headers = {}) => { res.writeHead(code, { "content-type": "application/json", ...cors, ...headers }); res.end(Buffer.isBuffer(data) ? data : JSON.stringify(data ?? {})); };
  if (req.method === "OPTIONS") return send(200);
  const bearer = (req.headers.authorization ?? "").replace("Bearer ", "");
  const isSecret = bearer === "sb_secret_test" || req.headers.apikey === "sb_secret_test";
  const json = () => JSON.parse(raw.toString() || "{}");
  try {
    if (path === "/auth/v1/token") {
      const { email, password } = json();
      const [u] = await sql`select id, email from auth.users where email = ${email ?? ""}`;
      if (!u || passwords.get(email) !== password) return send(400, { code: "invalid_credentials", msg: "Invalid login credentials" });
      return send(200, session(u));
    }
    if (path === "/auth/v1/user") {
      const u = sessions.get(bearer);
      if (!u) return send(401, { msg: "invalid token" });
      if (req.method === "PUT") passwords.set(u.email, json().password);
      return send(200, userOf(u));
    }
    if (path === "/auth/v1/logout") { sessions.delete(bearer); return send(204); }
    if (path === "/auth/v1/recover") return send(200);
    if (path === "/auth/v1/invite" && isSecret) {
      const [u] = await sql`insert into auth.users (email) values (${json().email}) returning id, email`;
      return send(200, userOf(u));
    }
    if (path === "/auth/v1/verify") {
      const [u] = await sql`select id, email from auth.users where email = ${json().token_hash}`;
      return u ? send(200, session(u)) : send(400, { msg: "expired" });
    }
    let m;
    if ((m = path.match(/^\/storage\/v1\/object\/upload\/sign\/(.+)$/))) {
      if (req.method === "POST") return isSecret ? send(200, { url: `/object/upload/sign/${m[1]}?token=t-${randomUUID()}` }) : send(403);
      if (!url.searchParams.get("token") || files.has(m[1])) return send(403);
      const form = await new Response(raw, { headers: { "content-type": req.headers["content-type"] } }).formData();
      const file = form.get("");
      files.set(m[1], Buffer.from(await file.arrayBuffer()));
      return send(200, { Key: m[1] });
    }
    if ((m = path.match(/^\/storage\/v1\/object\/sign\/(.+)$/))) {
      if (req.method === "POST") return isSecret ? send(200, { signedURL: `/object/sign/${m[1]}?token=d-${randomUUID()}` }) : send(403);
      if (!url.searchParams.get("token") || !files.has(m[1])) return send(404);
      return send(200, files.get(m[1]), { "content-type": "application/octet-stream", "content-disposition": `attachment; filename="${encodeURIComponent(url.searchParams.get("download") || "arquivo")}"` });
    }
    if ((m = path.match(/^\/storage\/v1\/object\/attachments\/?(.*)$/)) && isSecret) {
      if (req.method === "DELETE") { for (const p of json().prefixes) files.delete(`attachments/${p}`); return send(200, []); }
      const f = files.get(`attachments/${m[1]}`);
      return f ? send(200, f, { "content-type": "application/octet-stream" }) : send(404, { message: "not found" });
    }
    send(404, { msg: "not implemented in test double: " + req.method + " " + path });
  } catch (e) { send(500, { msg: e.message }); }
});
export const start = () => new Promise((r) => server.listen(54321, () => r(server)));
export const stop = async () => { server.closeAllConnections(); server.close(); await sql.end(); };
export const storedCount = () => files.size;
