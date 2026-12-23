"use client";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { Download, MessageCircle } from "lucide-react";
import { Alert, Empty, PriorityBadge, Spinner, StatusBadge } from "@/components/ui";
import { FilePicker } from "./file-picker";
import { api, ApiError, sendFiles } from "./client";
import { PRIORITY_LABEL, STATUS_LABEL, fmtDate, fmtDateTime, type Priority, type Status } from "@/lib/domain";
import type { Upload } from "@/features/requests/attachments";

type Data = {
  request: {
    protocol: string; requester_name: string; department: string; category: string; title: string; description: string;
    created_at: string; desired_date: string; confirmed_date: string | null; validated_priority: Priority | null;
    status: Status; needs_pickup: boolean; position: number | null; ahead: number | null;
    history: { event: string; from: string | null; to: string | null; actor: string; at: string }[];
    messages: { author: string; body: string; at: string }[];
    attachments: { id: string; name: string; size: number; origin: string; at: string }[];
  };
  announcements: { id: string; title: string; body: string }[];
  settings: { contact_label: string | null; contact_url: string | null; high_demand_active: boolean; high_demand_message: string };
};

function eventText(h: Data["request"]["history"][number]) {
  const status = (s: string | null) => STATUS_LABEL[s as Status] ?? s;
  switch (h.event) {
    case "criada": return "Solicitação recebida";
    case "status": return `Status: ${status(h.to)}`;
    case "prioridade": return `Prioridade validada: ${PRIORITY_LABEL[h.to as Priority] ?? "a validar"}`;
    case "previsao": return h.to ? `Previsão de entrega confirmada: ${fmtDate(h.to)}` : "Previsão de entrega retirada";
    case "mensagem": return h.to === "equipe" ? "Mensagem do Marketing" : "Sua mensagem foi enviada";
    case "anexo": return `Arquivo adicionado: ${h.to}`;
    case "aprovacao": return "Material aprovado por você";
    case "ajuste": return "Ajuste solicitado por você";
    default: return "Atualização";
  }
}

const subscribe = (cb: () => void) => { window.addEventListener("hashchange", cb); return () => window.removeEventListener("hashchange", cb); };

export function Tracking({ protocol }: { protocol: string }) {
  // The token lives in the URL fragment, which browsers never send to servers or logs.
  const token = useSyncExternalStore(subscribe, () => new URLSearchParams(location.hash.slice(1)).get("t") ?? "", () => null);
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const creds = { protocol, token: token ?? "" };

  const load = useCallback(async () => {
    if (token === null) return;
    try { setData(await api<Data>("/api/tracking", { protocol, token })); setError(null); }
    catch (e) { const a = e as ApiError; setError(a); if (a.status === 404) setData(null); }
  }, [protocol, token]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial fetch, state is set after await
    load();
    const timer = setInterval(() => { if (document.visibilityState === "visible") load(); }, 30_000);
    document.addEventListener("visibilitychange", load);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", load); };
  }, [load]);

  if (!data) return error ? <Alert tone="error" title="Não foi possível abrir">{error.message}{error.status !== 404 && <button className="link ml-2" onClick={load}>Tentar novamente</button>}</Alert> : <Spinner />;
  const r = data.request, s = data.settings;
  const closed = r.status === "finalizada" || r.status === "cancelada";

  return (
    <div className="space-y-5">
      {error && <Alert tone="warn">Sem conexão no momento. Os dados abaixo podem estar desatualizados.</Alert>}
      {s.high_demand_active && <Alert tone="warn" title="Alta demanda">{s.high_demand_message}</Alert>}
      {data.announcements.map((a) => <Alert key={a.id} title={a.title}><p className="whitespace-pre-line">{a.body}</p></Alert>)}

      <section className="card space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div><p className="text-sm text-muted" data-testid="protocol">{r.protocol}</p><h1 className="break-words">{r.title}</h1></div>
          <StatusBadge status={r.status} />
        </div>
        {r.position !== null && (
          <div className="rounded-card bg-canvas p-4" data-testid="queue">
            <p className="text-3xl font-semibold text-brand-brown">{r.position}º <span className="text-base font-normal text-muted">na fila</span></p>
            <p className="text-sm">{r.ahead === 0 ? "Nenhuma solicitação à frente." : r.ahead === 1 ? "1 solicitação à frente." : `${r.ahead} solicitações à frente.`}</p>
            <p className="hint">A posição pode mudar conforme novas prioridades da operação e não é uma previsão de entrega.</p>
          </div>
        )}
        {r.status === "pronta_retirada" && <Alert tone="success">Seu material está pronto para retirada no setor de Marketing.</Alert>}
        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          {([["Solicitante", r.requester_name], ["Setor", r.department], ["Categoria", r.category], ["Recebida em", fmtDateTime(r.created_at)],
            ["Data desejada", fmtDate(r.desired_date)], ["Previsão confirmada", r.confirmed_date ? fmtDate(r.confirmed_date) : "Ainda não confirmada"]] as const)
            .map(([k, v]) => <div key={k}><dt className="text-muted">{k}</dt><dd className="font-medium">{v}</dd></div>)}
          <div><dt className="text-muted">Prioridade validada</dt><dd><PriorityBadge priority={r.validated_priority} /></dd></div>
        </dl>
        <div><p className="text-sm text-muted">Descrição</p><p className="whitespace-pre-line break-words text-sm">{r.description}</p></div>
      </section>

      {r.status === "aguardando_aprovacao" && <Approval creds={creds} onDone={load} />}

      <section className="card space-y-4">
        <h2 className="section-title">Mensagens e arquivos</h2>
        {r.status === "aguardando_informacoes" && <Alert tone="warn" title="O Marketing precisa de informações">Responda abaixo para a solicitação voltar à análise.</Alert>}
        {r.messages.length === 0 && r.attachments.length === 0 && <Empty title="Nenhuma mensagem ou arquivo" />}
        <ul className="space-y-2">
          {r.messages.map((m, i) => (
            <li key={i} className={`rounded-card border border-line p-3 text-sm ${m.author === "equipe" ? "bg-brand-turquoise/10" : ""}`}>
              <p className="text-xs text-muted">{m.author === "equipe" ? "Marketing" : "Você"} · {fmtDateTime(m.at)}</p>
              <p className="whitespace-pre-line break-words">{m.body}</p>
            </li>
          ))}
        </ul>
        <ul className="space-y-1">{r.attachments.map((a) => <Attachment key={a.id} creds={creds} file={a} />)}</ul>
        {!closed && <Reply creds={creds} onDone={load} />}
      </section>

      <section className="card">
        <h2 className="section-title mb-3">Histórico</h2>
        <ol className="space-y-3 border-l border-line pl-4 text-sm">
          {[...r.history].reverse().map((h, i) => <li key={i}><p className="font-medium">{eventText(h)}</p><p className="text-xs text-muted">{fmtDateTime(h.at)}</p></li>)}
        </ol>
      </section>

      <section className="space-y-3 text-center">
        <p className="text-sm text-muted">Estamos trabalhando para atender todas as solicitações recebidas. Agradecemos sua compreensão e paciência enquanto nossa equipe organiza e executa cada demanda.</p>
        {s.contact_url
          ? <a className="btn btn-secondary" href={s.contact_url} target="_blank" rel="noopener noreferrer"><MessageCircle size={16} aria-hidden />{s.contact_label || "Falar com o Marketing"}</a>
          : <p className="text-xs text-muted">Canal de contato do Marketing ainda não configurado.</p>}
      </section>
    </div>
  );
}

type Creds = { protocol: string; token: string };

function Attachment({ creds, file }: { creds: Creds; file: Data["request"]["attachments"][number] }) {
  const [error, setError] = useState("");
  async function download() {
    setError("");
    try { const { url } = await api<{ url: string }>("/api/tracking/download", { ...creds, attachmentId: file.id }); location.assign(url); }
    catch (e) { setError((e as Error).message); }
  }
  return (
    <li className="flex flex-wrap items-center gap-2 text-sm">
      <button className="btn btn-ghost btn-sm" onClick={download}><Download size={14} aria-hidden /><span className="break-all text-left">{file.name}</span></button>
      <span className="text-xs text-muted">{file.origin === "equipe" ? "do Marketing" : "enviado por você"}</span>
      {error && <span className="error">{error}</span>}
    </li>
  );
}

function Approval({ creds, onDone }: { creds: Creds; onDone: () => Promise<void> }) {
  const [body, setBody] = useState(""), [busy, setBusy] = useState(false), [error, setError] = useState("");
  async function act(action: "approve" | "adjust") {
    if (action === "adjust" && body.trim().length < 3) return setError("Descreva o ajuste desejado.");
    if (action === "approve" && !confirm("Confirmar a aprovação do material?")) return;
    setBusy(true); setError("");
    try { await api("/api/tracking/action", { ...creds, action, body }); setBody(""); await onDone(); }
    catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }
  return (
    <section className="card space-y-3 border-brand-orange" data-testid="approval">
      <h2>Material aguardando sua aprovação</h2>
      <p className="text-sm text-muted">Confira as mensagens e os arquivos abaixo.</p>
      <label htmlFor="adjust" className="label">Ajustes (preencha apenas se for pedir mudança)</label>
      <textarea id="adjust" className="field" rows={3} maxLength={2000} value={body} onChange={(e) => setBody(e.target.value)} />
      {error && <p className="error" role="alert">{error}</p>}
      <div className="flex flex-col gap-3 sm:flex-row">
        <button className="btn btn-primary" disabled={busy} onClick={() => act("approve")}>Aprovar material</button>
        <button className="btn btn-secondary" disabled={busy} onClick={() => act("adjust")}>Solicitar ajustes</button>
      </div>
    </section>
  );
}

function Reply({ creds, onDone }: { creds: Creds; onDone: () => Promise<void> }) {
  const [body, setBody] = useState(""), [files, setFiles] = useState<File[]>([]), [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (body.trim().length < 3 && !files.length) return setResult({ tone: "error", text: "Escreva uma mensagem ou escolha um arquivo." });
    setBusy(true); setResult(null);
    try {
      if (files.length) { // files first, so they are there when the request goes back to triage
        const { uploads } = await api<{ uploads: Upload[] }>("/api/tracking/uploads", { ...creds, files: files.map((f) => ({ name: f.name, size: f.size })) });
        const { sent, failed } = await sendFiles(uploads, files);
        const rejected = sent.length ? (await api<{ rejected: string[] }>("/api/tracking/uploads/confirm", { ...creds, ids: sent })).rejected : [];
        if (failed.length || rejected.length) throw new Error(`Não foi possível enviar: ${[...failed, ...rejected].join(", ")}.`);
        setFiles([]);
      }
      if (body.trim().length >= 3) { await api("/api/tracking/action", { ...creds, action: "reply", body }); setBody(""); }
      setResult({ tone: "success", text: "Enviado ao Marketing." });
    } catch (err) { setResult({ tone: "error", text: (err as Error).message }); }
    finally { setBusy(false); await onDone(); }
  }
  return (
    <form onSubmit={send} className="space-y-3 border-t border-line pt-4">
      <div><label htmlFor="reply" className="label">Sua mensagem</label><textarea id="reply" className="field" rows={3} maxLength={2000} value={body} onChange={(e) => setBody(e.target.value)} /></div>
      <FilePicker label="Arquivos complementares (opcional)" id="reply-files" files={files} onChange={setFiles} />
      {result && <Alert tone={result.tone}>{result.text}</Alert>}
      <button className="btn btn-primary" disabled={busy}>{busy ? "Enviando…" : "Enviar ao Marketing"}</button>
    </form>
  );
}
