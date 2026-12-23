import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { filterOptions, requestDetail } from "@/features/admin/queries";
import { addNote, regenerateLink, sendMessage, updateManagement } from "@/features/admin/actions";
import { ActionForm } from "@/components/admin/action-form";
import { StatusForm } from "@/components/admin/status-form";
import { DownloadButton, StaffUpload } from "@/components/admin/attachments";
import { Due } from "@/components/admin/request-table";
import { PriorityBadge, StatusBadge } from "@/components/ui";
import { DETAIL_LABEL, PRIORITIES, PRIORITY_LABEL, STATUS_LABEL, fmtDate, fmtDateTime, type Priority, type Status } from "@/lib/domain";

const EVENT: Record<string, string> = { criada: "Criação", status: "Status", prioridade: "Prioridade", responsavel: "Responsável", previsao: "Previsão de entrega",
  retirada: "Retirada física", observacao: "Observação interna registrada", mensagem: "Mensagem", anexo: "Anexo", aprovacao: "Material aprovado", ajuste: "Ajuste solicitado", novo_link: "Novo link gerado" };

function value(event: string, v: string | null) {
  if (v === null) return "—";
  if (event === "status" || event === "criada") return STATUS_LABEL[v as Status] ?? v;
  if (event === "prioridade") return PRIORITY_LABEL[v as Priority] ?? v;
  if (event === "previsao") return fmtDate(v);
  if (event === "retirada") return v === "true" ? "Sim" : "Não";
  return v;
}

export default async function Detail({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireStaff();
  const { id } = await params;
  const [data, opts] = await Promise.all([requestDetail(me.id, id), filterOptions(me.id)]);
  if (!data) notFound();
  const r = data.request;
  const closed = r.status === "finalizada" || r.status === "cancelada";
  return (
    <div className="space-y-5">
      <Link href="/admin/solicitacoes" className="link text-sm">← Solicitações</Link>
      <div className="flex flex-wrap items-center gap-3">
        <div className="mr-auto min-w-0"><p className="text-sm text-muted">{r.protocol}{r.position && ` · ${r.position}º na fila`}</p><h1 className="break-words">{r.title}</h1></div>
        <StatusBadge status={r.status} /><PriorityBadge priority={r.validated_priority} />
      </div>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-5">
          <section className="card space-y-4">
            <h2 className="section-title">Dados da solicitação</h2>
            <dl className="grid gap-3 text-sm sm:grid-cols-3">
              {[["Solicitante", r.requester_name], ["Contato", r.requester_contact], ["Setor", r.department], ["Categoria", r.category], ["Entrada", fmtDateTime(r.created_at)],
                ["Data desejada", fmtDate(r.desired_date)], ["Prioridade sugerida", PRIORITY_LABEL[r.suggested_priority]],
                ...Object.entries(r.details).map(([k, v]) => [DETAIL_LABEL[k] ?? k, k === "data" ? fmtDate(v) : v])].map(([k, v]) => (
                <div key={k}><dt className="text-muted">{k}</dt><dd className="break-words font-medium">{v}</dd></div>
              ))}
              <div><dt className="text-muted">Prazo em vigor</dt><dd><Due r={r} /></dd></div>
            </dl>
            <div><p className="text-sm text-muted">Descrição</p><p className="whitespace-pre-line break-words text-sm">{r.description}</p></div>
            <div><p className="text-sm text-muted">Justificativa do prazo</p><p className="whitespace-pre-line break-words text-sm">{r.deadline_reason}</p></div>
          </section>

          <section className="card space-y-3">
            <h2 className="section-title">Anexos</h2>
            {data.attachments.length === 0 && <p className="text-sm text-muted">Nenhum anexo.</p>}
            <ul>{data.attachments.map((a) => <li key={a.id} className="flex flex-wrap items-center gap-2"><DownloadButton requestId={r.id} id={a.id} name={a.file_name} /><span className="text-xs text-muted">{a.origin === "equipe" ? "Marketing" : "Solicitante"} · {(a.size_bytes / 1024 / 1024).toFixed(1)} MB</span></li>)}</ul>
            {!closed && <StaffUpload requestId={r.id} />}
          </section>

          <section className="card space-y-3 bg-brand-turquoise/8">
            <h2 className="section-title">Mensagens com o solicitante <span className="badge border-brand-turquoise">Público</span></h2>
            <ul className="space-y-2">{data.messages.map((m) => <li key={m.id} className="rounded-field border border-line bg-surface p-3 text-sm"><p className="text-xs text-muted">{m.author_kind === "equipe" ? m.full_name ?? "Marketing" : r.requester_name} · {fmtDateTime(m.created_at)}</p><p className="whitespace-pre-line break-words">{m.body}</p></li>)}</ul>
            <ActionForm action={sendMessage.bind(null, r.id)} submit="Publicar mensagem">
              <label className="label" htmlFor="pub">Comunicado ao solicitante (ele verá)</label><textarea id="pub" name="body" className="field" rows={3} maxLength={2000} required />
            </ActionForm>
          </section>

          <section className="card space-y-3 bg-brand-orange/8">
            <h2 className="section-title">Observações internas <span className="badge border-brand-orange">Só a equipe</span></h2>
            <ActionForm action={addNote.bind(null, r.id)} submit="Registrar observação" variant="secondary">
              <label className="sr-only" htmlFor="note">Observação interna</label><textarea id="note" name="body" className="field" rows={3} maxLength={4000} required />
            </ActionForm>
            <ul className="space-y-2">{data.notes.map((n) => <li key={n.id} className="rounded-field border border-line bg-surface p-3 text-sm"><p className="text-xs text-muted">{n.full_name} · {fmtDateTime(n.created_at)}</p><p className="whitespace-pre-line break-words">{n.body}</p></li>)}</ul>
          </section>

          <section className="card">
            <h2 className="section-title mb-3">Histórico completo</h2>
            <ol className="space-y-3 border-l border-line pl-4 text-sm">{data.history.map((h) => (
              <li key={h.id}>
                <p className="font-medium">{EVENT[h.event] ?? h.event}
                  {["status", "prioridade", "responsavel", "previsao", "retirada"].includes(h.event) && `: ${value(h.event, h.from_value)} → ${value(h.event, h.to_value)}`}
                  {h.event === "anexo" && `: ${h.to_value}`}</p>
                <p className="text-xs text-muted">{fmtDateTime(h.created_at)} · {h.full_name ?? (h.actor_kind === "solicitante" ? "Solicitante" : "Sistema")} · {h.visible_to_requester ? "visível ao solicitante" : "interno"}</p>
                {h.justification && <p className="text-xs">Justificativa: {h.justification}</p>}
              </li>
            ))}</ol>
          </section>
        </div>

        <aside className="space-y-5">
          <section className="card space-y-3"><h2>Status</h2><StatusForm id={r.id} status={r.status} priority={r.validated_priority} suggested={r.suggested_priority} needsPickup={r.needs_pickup} /></section>
          {!closed && (
            <section className="card space-y-3"><h2>Gestão</h2>
              <ActionForm fieldsKey={`${r.validated_priority}|${r.assignee_id}|${r.confirmed_date}|${r.needs_pickup}`} action={updateManagement.bind(null, r.id)} submit="Salvar">
                <div><label className="label" htmlFor="m-priority">Prioridade validada</label>
                  <select id="m-priority" name="priority" className="field" defaultValue={r.validated_priority ?? ""}><option value="">A validar</option>{PRIORITIES.map((p) => <option key={p} value={p}>{PRIORITY_LABEL[p]}</option>)}</select></div>
                <div><label className="label" htmlFor="assignee">Responsável</label>
                  <select id="assignee" name="assignee" className="field" defaultValue={r.assignee_id ?? ""}><option value="">Sem responsável</option>{opts.team.filter((t) => t.active || t.id === r.assignee_id).map((t) => <option key={t.id} value={t.id}>{t.full_name}</option>)}</select></div>
                <div><label className="label" htmlFor="forecast">Previsão de entrega confirmada</label><input id="forecast" type="date" name="confirmed_date" className="field" defaultValue={r.confirmed_date ?? ""} /><p className="hint">O solicitante vê esta data.</p></div>
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="needs_pickup" defaultChecked={r.needs_pickup} className="size-4 accent-brand-brown" /> Tem retirada física</label>
                <div><label className="label" htmlFor="why">Justificativa da mudança (interna, opcional)</label><input id="why" name="justification" className="field" maxLength={1000} /></div>
              </ActionForm>
            </section>
          )}
          <section className="card space-y-3"><h2>Link de acompanhamento</h2>
            <p className="text-xs text-muted">O link atual não pode ser recuperado. Gerar outro desativa o anterior.</p>
            <ActionForm action={regenerateLink.bind(null, r.id)} submit="Gerar novo link" variant="danger" confirmText="O link atual vai parar de funcionar. Continuar?" />
          </section>
        </aside>
      </div>
    </div>
  );
}
