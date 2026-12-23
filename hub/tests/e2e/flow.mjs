// Browser end-to-end flows: real app (production build) + real PostgreSQL + Auth/Storage test double.
import { spawn } from "node:child_process";
import { writeFileSync, mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright";
import postgres from "postgres";
import { passwords, start, stop, storedCount } from "./fake-supabase.mjs";

const BASE = "http://localhost:3100", OUT = "test-results";
mkdirSync(OUT, { recursive: true });
const sql = postgres(process.env.DATABASE_URL, { onnotice: () => {} });
const results = [], consoleErrors = [];
let failed = 0;
async function step(name, fn) {
  try { await fn(); results.push(["PASS", name]); console.log("PASS", name); }
  catch (e) { failed++; results.push(["FAIL", name]); console.log("FAIL", name, "\n  ", e.message.split("\n").slice(0, 6).join("\n   ")); }
}
const must = (c, m) => { if (!c) throw new Error(m); };

for (const [email, name, role, pw] of [["admin@teste.local", "Admin de Teste", "admin", "senha-admin-123"], ["membro@teste.local", "Membro de Teste", "membro", "senha-membro-123"]]) {
  const [u] = await sql`insert into auth.users (email) values (${email}) returning id`;
  await sql`insert into profiles (id, full_name, role) values (${u.id}, ${name}, ${role})`;
  passwords.set(email, pw);
}
await start();
const app = spawn("npx", ["next", "start", "-p", "3100"], { env: process.env, stdio: ["ignore", "pipe", "pipe"], detached: true });
let serverLog = "";
app.stdout.on("data", (d) => (serverLog += d)); app.stderr.on("data", (d) => (serverLog += d));
for (let i = 0; i < 60; i++) { try { await fetch(BASE + "/acompanhar"); break; } catch { await new Promise((r) => setTimeout(r, 500)); } }

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
async function newPage(viewport, extra = {}) {
  const ctx = await browser.newContext({ viewport, locale: "pt-BR", timezoneId: "America/Sao_Paulo", ...extra });
  const page = await ctx.newPage();
  page.setDefaultTimeout(8000);
  page.on("pageerror", (e) => consoleErrors.push(e.message));
  page.on("console", (m) => m.type() === "error" && !/status of (4\d\d)/.test(m.text()) && consoleErrors.push(page.url().split("#")[0] + " " + m.text()));
  page.on("dialog", (d) => d.accept());
  return page;
}
const phone = await newPage({ width: 390, height: 844 }, { hasTouch: true });
const desk = await newPage({ width: 1366, height: 850 });
const shot = (p, n) => p.screenshot({ path: `${OUT}/${n}.png`, fullPage: true });
const noOverflow = async (p) => { const w = await p.evaluate(() => [document.documentElement.scrollWidth, innerWidth]); must(w[0] <= w[1] + 1, `rolagem horizontal: ${w}`); };
let link, protocol, id;

await step("abertura aparece uma vez por sessão e some sozinha", async () => {
  await phone.goto(BASE);
  await phone.getByTestId("intro").waitFor();
  await phone.waitForTimeout(1900);
  await phone.screenshot({ path: `${OUT}/01-abertura.png` });
  await phone.getByTestId("intro").waitFor({ state: "detached", timeout: 4000 });
  await phone.reload();
  must(!(await phone.getByTestId("intro").isVisible()), "reapareceu após recarregar");
  await phone.getByRole("link", { name: "Acompanhar solicitação" }).click();
  await phone.waitForURL("**/acompanhar");
  await phone.getByRole("link", { name: /Santíssimo Resort/ }).click();
  await phone.waitForURL(BASE + "/");
  must(!(await phone.getByTestId("intro").isVisible()), "reapareceu na navegação interna");
  await phone.getByRole("heading", { name: "Como funciona" }).waitFor();
  await noOverflow(phone); await shot(phone, "02-inicio-celular");
});
await step("movimento reduzido: abertura estática e breve", async () => {
  const p = await newPage({ width: 390, height: 700 }, { reducedMotion: "reduce" });
  await p.goto(BASE);
  const anim = await p.locator(".intro-logo").evaluate((e) => getComputedStyle(e).animationName);
  must(anim === "none", "logo animada: " + anim);
  await p.context().close();
});
await step("formulário sem setores avisa em vez de simular", async () => {
  await phone.goto(BASE + "/solicitar");
  await phone.getByText("ainda precisa cadastrar os setores").waitFor();
});
await step("admin: login errado, login certo, cadastra setor", async () => {
  await desk.goto(BASE + "/admin");
  await desk.waitForURL("**/admin/login");
  await desk.getByLabel("E-mail").fill("admin@teste.local");
  await desk.getByLabel("Senha").fill("errada");
  await desk.getByRole("button", { name: "Entrar" }).click();
  await desk.getByText("E-mail ou senha incorretos.").waitFor();
  await desk.getByLabel("E-mail").fill("admin@teste.local");
  await desk.getByLabel("Senha").fill("senha-admin-123");
  await desk.getByRole("button", { name: "Entrar" }).click();
  await desk.getByRole("heading", { name: "Visão geral" }).waitFor();
  await desk.goto(BASE + "/admin/configuracoes");
  await desk.getByLabel("Novo setor").fill("Recepção (teste)");
  await desk.getByRole("button", { name: "Adicionar setor" }).click();
  await desk.getByText("Setor cadastrado.").waitFor();
  await desk.getByLabel("Texto do botão de contato").fill("Falar com o Marketing");
  await desk.getByLabel("Canal oficial").fill("javascript:alert(1)");
  await desk.getByRole("button", { name: "Salvar configurações" }).click();
  await desk.getByText("O canal deve começar").waitFor();
  await desk.getByLabel("Canal oficial").fill("mailto:marketing@teste.local");
  await desk.getByRole("button", { name: "Salvar configurações" }).click();
  await desk.getByText("Configurações salvas.").waitFor();
  await desk.getByLabel("Nome", { exact: true }).fill("Convidada Teste");
  await desk.getByLabel("E-mail").fill("nova@teste.local");
  await desk.getByRole("button", { name: "Enviar convite" }).click();
  await desk.getByText("Convite enviado.").waitFor();
});
await step("formulário valida campos e formato de arquivo", async () => {
  await phone.goto(BASE + "/solicitar");
  await phone.getByRole("button", { name: "Enviar solicitação" }).click();
  await phone.getByText("Revise os campos destacados.").waitFor();
  writeFileSync(`${OUT}/virus.exe`, "MZxxxxxxxxxxxx");
  await phone.locator("#files").setInputFiles(`${OUT}/virus.exe`);
  await phone.getByText("formato não permitido").first().waitFor();
  await noOverflow(phone);
});
await step("envio com anexo gera protocolo e link; arquivo falsificado é recusado", async () => {
  await phone.goto(BASE + "/solicitar");
  await phone.getByLabel("Nome completo").fill("Solicitante de Teste");
  await phone.getByLabel("Setor").selectOption({ label: "Recepção (teste)" });
  await phone.getByLabel("Contato", { exact: true }).fill("ramal 200");
  await phone.getByLabel("Categoria").selectOption({ label: "Materiais gráficos" });
  await phone.getByLabel("Título da demanda").fill("Placas de sinalização");
  await phone.getByLabel("Descrição detalhada").fill("Placas para a área da piscina, com o texto revisado.");
  await phone.getByLabel("Quantidade (opcional)").fill("10");
  await phone.getByLabel("Data desejada").fill("2030-03-15");
  await phone.getByLabel("Justificativa do prazo").fill("Antes da alta temporada");
  writeFileSync(`${OUT}/referencia.pdf`, "%PDF-1.4\n% teste\n%%EOF\n");
  writeFileSync(`${OUT}/falso.png`, "<script>alert(1)</script>");
  await phone.locator("#files").setInputFiles([`${OUT}/referencia.pdf`, `${OUT}/falso.png`]);
  await shot(phone, "03-formulario-celular");
  await phone.getByRole("button", { name: "Enviar solicitação" }).click();
  await phone.getByTestId("confirmation").waitFor();
  protocol = await phone.getByTestId("protocol").innerText();
  must(/^MKT-\d{4}-0001$/.test(protocol), protocol);
  link = await phone.getByLabel("Seu link individual").inputValue();
  await phone.getByText(/Recusados.*falso\.png/).waitFor();
  must(storedCount() === 1, "arquivos no storage: " + storedCount());
  await shot(phone, "04-confirmacao-celular");
  [{ id }] = await sql`select id from requests where protocol = ${protocol}`;
  const [row] = await sql`select encode(token_hash,'hex') as h from requests where id = ${id}`;
  must(!link.includes(row.h), "token armazenado em claro");
});
await step("acompanhamento abre só com o token certo e permite baixar o anexo", async () => {
  await phone.getByRole("link", { name: "Abrir acompanhamento" }).click();
  await phone.getByRole("heading", { name: "Placas de sinalização" }).waitFor();
  must(!(await phone.getByTestId("queue").isVisible()), "posição antes da triagem");
  const dl = phone.waitForEvent("download");
  await phone.getByRole("button", { name: "referencia.pdf" }).click();
  await dl;
  const wrong = await newPage({ width: 390, height: 700 });
  await wrong.goto(`${BASE}/acompanhar/${protocol}#t=${"A".repeat(43)}`);
  await wrong.getByText("Link inválido ou substituído").waitFor();
  must(!(await wrong.getByText("Placas de sinalização").isVisible()), "vazou dados");
  await wrong.context().close();
});
await step("triagem: pede informações, solicitante responde", async () => {
  await desk.goto(`${BASE}/admin/solicitacoes/${id}`);
  await desk.getByLabel("Novo status").selectOption("em_triagem");
  await desk.getByRole("button", { name: "Atualizar status" }).click();
  await desk.getByRole("option", { name: "Aguardando atendimento" }).waitFor({ state: "attached" });
  await desk.getByLabel("Novo status").selectOption("aguardando_informacoes");
  await desk.getByLabel("Mensagem ao solicitante").fill("Qual o texto de cada placa?");
  await desk.getByRole("button", { name: "Atualizar status" }).click();
  await desk.getByRole("option", { name: "Em triagem" }).waitFor({ state: "attached" });
  await phone.reload();
  await phone.getByText("Qual o texto de cada placa?").waitFor();
  await phone.getByLabel("Sua mensagem").fill("Proibido correr; Use a ducha.");
  await phone.getByRole("button", { name: "Enviar ao Marketing" }).click();
  await phone.getByText("Enviado ao Marketing.").waitFor();
  await phone.getByRole("heading", { name: "Placas de sinalização" }).waitFor();
  const [r] = await sql`select status from requests where id = ${id}`;
  must(r.status === "em_triagem", r.status);
});
await step("fila, prioridade, responsável, previsão e observação interna", async () => {
  await desk.reload();
  await desk.getByLabel("Novo status").selectOption("aguardando_atendimento");
  await desk.getByLabel("Prioridade validada").first().selectOption("alta");
  await desk.getByRole("button", { name: "Atualizar status" }).click();
  await desk.getByText("· 1º na fila").waitFor();
  await desk.getByLabel("Responsável").selectOption({ label: "Membro de Teste" });
  await desk.getByLabel("Previsão de entrega confirmada").fill("2030-03-20");
  await desk.getByRole("button", { name: "Salvar" }).click();
  await desk.getByText("Alterações salvas.").waitFor();
  await desk.getByLabel("Observação interna", { exact: true }).fill("SEGREDO-INTERNO orçamento apertado");
  await desk.getByRole("button", { name: "Registrar observação" }).click();
  await desk.getByText("SEGREDO-INTERNO").waitFor();
  await shot(desk, "05-detalhe-admin");
  await phone.reload();
  await phone.getByTestId("queue").waitFor();
  must((await phone.getByTestId("queue").innerText()).includes("1º"), "posição");
  await phone.getByText("20/03/2030").first().waitFor();
  const body = await phone.locator("body").innerText();
  must(!body.includes("SEGREDO") && !body.includes("Membro de Teste"), "dado interno exposto");
  await noOverflow(phone); await shot(phone, "06-acompanhamento-celular");
});
await step("alta demanda e comunicado aparecem no portal", async () => {
  await desk.goto(BASE + "/admin/comunicados");
  await desk.getByLabel("Mostrar no acompanhamento").check();
  await desk.getByRole("button", { name: "Salvar aviso" }).click();
  await desk.getByText("Aviso de alta demanda atualizado.").waitFor();
  await desk.getByLabel("Título").fill("Recesso de teste");
  await desk.getByLabel("Texto", { exact: true }).fill("Comunicado de teste.");
  await desk.getByRole("button", { name: "Publicar" }).click();
  await desk.getByText("Comunicado publicado.").waitFor();
  await phone.reload();
  await phone.getByText("Alta demanda").waitFor();
  await phone.getByText("Recesso de teste").waitFor();
});
await step("produção, material para aprovação, ajuste e aprovação", async () => {
  await desk.goto(`${BASE}/admin/solicitacoes/${id}`);
  await desk.getByLabel("Novo status").selectOption("em_producao");
  await desk.getByRole("button", { name: "Atualizar status" }).click();
  await desk.getByRole("option", { name: "Aguardando aprovação" }).waitFor({ state: "attached" });
  writeFileSync(`${OUT}/arte.pdf`, "%PDF-1.4\n% arte\n%%EOF\n");
  await desk.locator("#staff-files").setInputFiles(`${OUT}/arte.pdf`);
  await desk.getByRole("button", { name: "Enviar arquivos" }).click();
  await desk.getByText("Arquivos publicados").waitFor();
  const askApproval = async (msg) => {
    await desk.reload();
    await desk.getByLabel("Novo status").selectOption("aguardando_aprovacao");
    await desk.getByLabel("Mensagem ao solicitante").fill(msg);
    await desk.getByRole("button", { name: "Atualizar status" }).click();
    await desk.getByRole("option", { name: "Finalizada" }).waitFor({ state: "attached" });
    await phone.reload();
    await phone.getByTestId("approval").waitFor();
  };
  await askApproval("Segue a primeira versão.");
  await phone.getByLabel(/Ajustes/).fill("Aumentar a letra.");
  await phone.getByRole("button", { name: "Solicitar ajustes" }).click();
  await phone.getByTestId("approval").waitFor({ state: "detached" });
  await askApproval("Versão ajustada.");
  await phone.getByRole("button", { name: "Aprovar material" }).click();
  await phone.getByTestId("approval").waitFor({ state: "detached" });
  const [r] = await sql`select status from requests where id = ${id}`;
  must(r.status === "finalizada", r.status);
});
await step("novo link invalida o anterior", async () => {
  await desk.reload();
  await desk.getByRole("button", { name: "Gerar novo link" }).click();
  const fresh = await desk.getByLabel("Novo link de acompanhamento").inputValue();
  must(fresh !== link, "mesmo link");
  await phone.reload();
  await phone.getByText("Link inválido ou substituído").waitFor();
  await phone.goto(fresh);
  await phone.getByRole("heading", { name: "Placas de sinalização" }).waitFor();
});
await step("painel: indicadores, busca, filtros e layout", async () => {
  await desk.goto(BASE + "/admin");
  await desk.getByRole("heading", { name: "Visão geral" }).waitFor();
  await shot(desk, "07-dashboard");
  await desk.goto(BASE + "/admin/solicitacoes?q=solicitante&status=finalizada&priority=alta");
  await desk.getByText("1 resultado(s)").waitFor();
  await desk.goto(BASE + "/admin/solicitacoes?q=%25_inexistente&category=1");
  await desk.getByText("Nenhum resultado").waitFor();
  await desk.goto(BASE + "/admin/solicitacoes");
  await noOverflow(desk); await shot(desk, "08-lista");
  await desk.setViewportSize({ width: 390, height: 844 });
  for (const path of ["/admin", "/admin/solicitacoes", `/admin/solicitacoes/${id}`, "/admin/comunicados", "/admin/configuracoes"]) {
    await desk.goto(BASE + path); await noOverflow(desk);
  }
  await shot(desk, "09-config-celular");
  await desk.setViewportSize({ width: 1366, height: 850 });
});
await step("acessibilidade: sem violações sérias (axe, WCAG A/AA)", async () => {
  const source = readFileSync("node_modules/axe-core/axe.min.js", "utf8");
  const found = [];
  const check = async (p, label) => {
    await p.locator("h1").first().waitFor();
    await p.evaluate(source);
    const r = await p.evaluate(() => window.axe.run(document, { runOnly: ["wcag2a", "wcag2aa"] }));
    for (const v of r.violations.filter((v) => ["serious", "critical"].includes(v.impact))) found.push(`${label}: ${v.id} ${v.nodes[0].target}`);
  };
  const p = await newPage({ width: 390, height: 844 }, { reducedMotion: "reduce" });
  for (const path of ["/", "/solicitar", "/acompanhar", "/admin/login"]) { await p.goto(BASE + path); await p.waitForTimeout(1400); await check(p, path); }
  await check(phone, "acompanhamento");
  for (const path of ["/admin", "/admin/solicitacoes", `/admin/solicitacoes/${id}`, "/admin/comunicados", "/admin/configuracoes"]) {
    await desk.goto(BASE + path); await check(desk, path.replace(id, ":id"));
  }
  await p.context().close();
  must(!found.length, found.join(" | "));
});
await step("membro não acessa configurações; sair encerra a sessão", async () => {
  const p = await newPage({ width: 1280, height: 800 });
  await p.goto(BASE + "/admin/login");
  await p.getByLabel("E-mail").fill("membro@teste.local");
  await p.getByLabel("Senha").fill("senha-membro-123");
  await p.getByRole("button", { name: "Entrar" }).click();
  await p.getByRole("heading", { name: "Visão geral" }).waitFor();
  must((await p.getByRole("link", { name: "Configurações" }).count()) === 0, "link visível");
  await p.goto(BASE + "/admin/configuracoes");
  await p.waitForURL(BASE + "/admin");
  await p.getByRole("button", { name: "Sair" }).click();
  await p.waitForURL("**/admin/login");
  await p.goto(BASE + "/admin/solicitacoes");
  await p.waitForURL("**/admin/login");
  await p.context().close();
});
await step("API recusa origem externa, dados inválidos e cron sem segredo", async () => {
  const post = (path, body, origin) => fetch(BASE + path, { method: "POST", headers: { "content-type": "application/json", ...(origin ? { origin } : {}) }, body });
  must((await post("/api/requests", "{}", "https://evil.example")).status === 403, "origem externa");
  must((await post("/api/requests", "{}")).status === 403, "sem origem");
  must((await post("/api/requests", '{"data":{}}', BASE)).status === 422, "dados inválidos");
  must((await post("/api/requests", "não é json", BASE)).status === 400, "json inválido");
  must((await fetch(BASE + "/api/cron/retention")).status === 401, "cron aberto");
});
await step("cabeçalhos de segurança", async () => {
  const h = (await fetch(BASE)).headers;
  must(h.get("content-security-policy")?.includes("frame-ancestors 'none'"), "csp");
  must(h.get("referrer-policy") === "no-referrer", "referrer");
});

await browser.close();
process.kill(-app.pid);
await stop(); await sql.end();
writeFileSync(`${OUT}/results.txt`, results.map((r) => r.join(" ")).join("\n") + "\n");
console.log(`\n${results.length - failed}/${results.length} passaram`);
if (consoleErrors.length) console.log("Erros no console:", [...new Set(consoleErrors)].slice(0, 8));
const errs = serverLog.split("\n").filter((l) => /error/i.test(l));
if (errs.length) console.log("Log do servidor:", errs.slice(0, 8));
process.exit(failed ? 1 : 0);
