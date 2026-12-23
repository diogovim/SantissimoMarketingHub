import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createHash, randomBytes } from "node:crypto";
import postgres from "postgres";
import { STATUSES, TRANSITIONS } from "../../src/lib/domain";

const sql = postgres(process.env.DATABASE_URL!, { max: 8, onnotice: () => {} });
const hash = (t: string) => createHash("sha256").update(t).digest();
type Tx = postgres.TransactionSql;

/** Same mechanism the app uses: role + JWT claims inside a transaction. */
function as<T>(role: "anon" | "authenticated" | "service_role", uid: string | null, fn: (tx: Tx) => Promise<T>,
  ctx: Record<string, string> = {}) {
  return sql.begin(async (tx) => {
    await tx`select set_config('request.jwt.claims', ${uid ? JSON.stringify({ sub: uid }) : ""}, true)`;
    for (const [k, v] of Object.entries(ctx)) await tx`select set_config(${"app." + k}, ${v}, true)`;
    await tx.unsafe(`set local role ${role}`);
    return fn(tx);
  }) as Promise<T>;
}

let admin: string, member: string, outsider: string, dept: string;

async function create(name = "Pessoa Teste") {
  const token = randomBytes(32).toString("base64url");
  const [r] = await as("service_role", null, (tx) => tx`select * from create_request(${hash(token)}, ${tx.json({
    requester_name: name, requester_contact: "ramal 100", department_id: dept, category_id: 1,
    title: "Cartaz", description: "Descrição suficientemente longa", deadline_reason: "Evento",
    desired_date: "2030-01-10", suggested_priority: "urgente" })})`);
  return { id: r.id as string, protocol: r.protocol as string, token };
}
const update = (uid: string, id: string, patch: Record<string, unknown>, ctx: Record<string, string> = {}) =>
  as("authenticated", uid, (tx) => tx`update requests set ${tx(patch)} where id = ${id} returning id`, ctx);
const tracking = async (protocol: string, token: string) =>
  (await as("service_role", null, (tx) => tx`select get_tracking(${protocol}, ${hash(token)}) as t`))[0].t;
async function enqueue(id: string, priority: string) {
  await update(member, id, { status: "em_triagem" });
  await update(member, id, { status: "aguardando_atendimento", validated_priority: priority });
}

beforeAll(async () => {
  const mk = async (email: string) => (await sql`insert into auth.users (email) values (${email}) returning id`)[0].id;
  admin = await mk("admin@test.local"); member = await mk("member@test.local"); outsider = await mk("out@test.local");
  await sql`insert into profiles (id, full_name, role) values (${admin}, 'Admin Teste', 'admin'), (${member}, 'Membro Teste', 'membro')`;
  dept = (await sql`insert into departments (name) values ('Setor Teste') returning id`)[0].id;
});
afterAll(() => sql.end());

describe("protocolo", () => {
  it("é sequencial e único sob concorrência", async () => {
    const all = await Promise.all(Array.from({ length: 25 }, () => create()));
    const n = all.map((r) => Number(r.protocol.split("-")[2])).sort((a, b) => a - b);
    expect(new Set(n).size).toBe(25);
    expect(n.at(-1)! - n[0]).toBe(24);
    expect(all[0].protocol).toMatch(/^MKT-\d{4}-\d{4}$/);
  });
});

describe("fila única", () => {
  it("ordena por prioridade validada e depois pela chegada; só conta quem aguarda atendimento", async () => {
    await sql`delete from requests`;
    const a = await create("Aaa"), b = await create("Bbb"), c = await create("Ccc");
    expect((await tracking(a.protocol, a.token)).position).toBeNull(); // not triaged yet
    await enqueue(a.id, "normal"); await enqueue(b.id, "normal"); await enqueue(c.id, "urgente");
    const pos = async (r: typeof a) => (await tracking(r.protocol, r.token)).position;
    expect([await pos(c), await pos(a), await pos(b)]).toEqual([1, 2, 3]);
    await update(member, c.id, { status: "em_producao" });
    expect([await pos(a), await pos(b)]).toEqual([1, 2]);
    await update(member, a.id, { status: "aguardando_informacoes" }, { public_message: "Envie o texto" });
    expect(await pos(b)).toBe(1);
    // returns to queue with ORIGINAL arrival date: a goes back ahead of b
    await as("service_role", null, (tx) => tx`select requester_action(${a.protocol}, ${hash(a.token)}, 'reply', 'Segue o texto')`);
    expect((await tracking(a.protocol, a.token)).status).toBe("em_triagem");
    await update(member, a.id, { status: "aguardando_atendimento" });
    expect([await pos(a), await pos(b)]).toEqual([1, 2]);
    expect((await tracking(b.protocol, b.token)).ahead).toBe(1);
  });
});

describe("status e histórico", () => {
  it("a matriz de status da tela é idêntica à do banco", async () => {
    for (const a of STATUSES) for (const b of STATUSES) {
      const [{ ok }] = await sql`select can_transition(${a}::request_status, ${b}::request_status) as ok`;
      expect(ok, `${a} -> ${b}`).toBe(TRANSITIONS[a].includes(b));
    }
  });
  it("bloqueia saltos, exige justificativa e registra tudo", async () => {
    const r = await create();
    await expect(update(member, r.id, { status: "em_producao" })).rejects.toThrow(/não permitida/);
    await expect(update(member, r.id, { status: "cancelada" })).rejects.toThrow(/justificativa/);
    await update(member, r.id, { status: "cancelada" }, { justification: "Motivo interno secreto" });
    await expect(update(member, r.id, { assignee_id: member })).rejects.toThrow(/encerrada/);
    const h = await as("authenticated", member, (tx) => tx`select * from request_history where request_id = ${r.id} order by id`);
    expect(h.map((x) => x.event)).toEqual(["criada", "status"]);
    expect(h[1].actor_id).toBe(member);
    expect(JSON.stringify(await tracking(r.protocol, r.token))).not.toContain("secreto");
  });
  it("aprovação e ajuste pelo solicitante respeitam a retirada física", async () => {
    const act = (r: { protocol: string; token: string }, a: string, b = "") =>
      as("service_role", null, (tx) => tx`select requester_action(${r.protocol}, ${hash(r.token)}, ${a}, ${b})`);
    const toApproval = async (pickup: boolean) => {
      const r = await create(); await enqueue(r.id, "alta");
      await update(member, r.id, { status: "em_producao", needs_pickup: pickup });
      await update(member, r.id, { status: "aguardando_aprovacao" }, { public_message: "Confira a arte" });
      return r;
    };
    const digital = await toApproval(false);
    await act(digital, "adjust", "Trocar a cor");
    expect((await tracking(digital.protocol, digital.token)).status).toBe("em_producao");
    await expect(act(digital, "approve")).rejects.toThrow(/aprovação/);
    await update(member, digital.id, { status: "aguardando_aprovacao" }, { public_message: "Nova versão" });
    await act(digital, "approve");
    expect((await tracking(digital.protocol, digital.token)).status).toBe("finalizada");
    const physical = await toApproval(true);
    await act(physical, "approve");
    expect((await tracking(physical.protocol, physical.token)).status).toBe("pronta_retirada");
  });
});

describe("segurança", () => {
  it("anônimo não lê, não grava nem executa nada", async () => {
    for (const q of ["select * from requests", "select * from request_internal_notes", "select * from system_settings",
      "insert into departments (name) values ('x1')", "select queue_position(gen_random_uuid())",
      "select get_tracking('MKT-2026-0001', '\\x00')"])
      await expect(as("anon", null, (tx) => tx.unsafe(q)), q).rejects.toThrow(/permission denied/);
  });
  it("token errado ou de outra solicitação não abre nada; novo link invalida o antigo", async () => {
    const a = await create(), b = await create();
    expect(await tracking(a.protocol, b.token)).toBeNull();
    const novo = randomBytes(32).toString("base64url");
    await as("authenticated", member, (tx) => tx`select rotate_token(${a.id}, ${hash(novo)})`);
    expect(await tracking(a.protocol, a.token)).toBeNull();
    expect((await tracking(a.protocol, novo)).protocol).toBe(a.protocol);
    await expect(as("authenticated", outsider, (tx) => tx`select rotate_token(${a.id}, ${hash(novo)})`)).rejects.toThrow(/negado/);
  });
  it("observações internas nunca chegam ao solicitante", async () => {
    const r = await create();
    await as("authenticated", member, (tx) => tx`insert into request_internal_notes (request_id, author_id, body) values (${r.id}, ${member}, 'NOTA-SIGILOSA')`);
    await update(member, r.id, { assignee_id: admin });
    const t = JSON.stringify(await tracking(r.protocol, r.token));
    expect(t).not.toContain("NOTA-SIGILOSA");
    expect(t).not.toContain("Admin Teste");
    expect(t).not.toContain("ramal 100");
  });
  it("usuário autenticado sem perfil ativo não vê nada", async () => {
    await create();
    expect(await as("authenticated", outsider, (tx) => tx`select id from requests`)).toHaveLength(0);
    expect(await as("authenticated", outsider, (tx) => tx`select id from request_history`)).toHaveLength(0);
  });
  it("equipe não lê o hash do token, não apaga, não reescreve histórico nem dados do solicitante", async () => {
    for (const q of ["select token_hash from requests", "delete from requests", "delete from request_history",
      "update request_history set to_value = 'x'", "update requests set requester_name = 'Outro'", "select create_request('\\x00', '{}')"])
      await expect(as("authenticated", admin, (tx) => tx.unsafe(q)), q).rejects.toThrow(/permission denied/);
  });
  it("membro não gerencia usuários, setores nem configurações; pode ativar alta demanda", async () => {
    await expect(as("authenticated", member, (tx) => tx`insert into departments (name) values ('Novo')`)).rejects.toThrow(/row-level security/);
    await as("authenticated", member, (tx) => tx`update profiles set role = 'admin' where id = ${member}`);
    expect((await sql`select role from profiles where id = ${member}`)[0].role).toBe("membro");
    await expect(as("authenticated", member, (tx) => tx`update system_settings set retention_months = 6`)).rejects.toThrow(/administradores/);
    await as("authenticated", member, (tx) => tx`update system_settings set high_demand_active = true`);
  });
  it("mantém ao menos um administrador", async () => {
    await expect(as("authenticated", admin, (tx) => tx`update profiles set active = false where id = ${admin}`)).rejects.toThrow(/administrador/);
  });
  it("limite de requisições", async () => {
    const hits = [];
    for (let i = 0; i < 4; i++) hits.push((await sql`select hit_rate_limit('k', 3, 3600) as ok`)[0].ok);
    expect(hits).toEqual([true, true, true, false]);
  });
  it("todas as tabelas públicas têm RLS e o bucket é privado", async () => {
    expect(await sql`select tablename from pg_tables where schemaname='public' and not rowsecurity`).toHaveLength(0);
    expect((await sql`select public from storage.buckets where id='attachments'`)[0].public).toBe(false);
  });
});
