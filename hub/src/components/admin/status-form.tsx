"use client";
import { useState } from "react";
import { ActionForm } from "./action-form";
import { changeStatus } from "@/features/admin/actions";
import { PRIORITIES, PRIORITY_LABEL, STATUS_LABEL, TRANSITIONS, type Priority, type Status } from "@/lib/domain";

export function StatusForm({ id, status, priority, suggested, needsPickup }: { id: string; status: Status; priority: Priority | null; suggested: Priority; needsPickup: boolean }) {
  const options = TRANSITIONS[status].filter((s) => s !== "pronta_retirada" || needsPickup);
  const [next, setNext] = useState<Status | "">("");
  if (!options.length) return <p className="text-sm text-muted">Solicitação encerrada: o status não muda mais.</p>;
  const needsMessage = next === "aguardando_informacoes" || next === "aguardando_aprovacao";
  const chosen = next && options.includes(next) ? next : "";
  return (
    <ActionForm fieldsKey={status} action={changeStatus.bind(null, id)} submit="Atualizar status">
      <div><label className="label" htmlFor="status">Novo status</label>
        <select id="status" name="status" required className="field" value={chosen} onChange={(e) => setNext(e.target.value as Status)}>
          <option value="" disabled>Selecione…</option>{options.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
        </select></div>
      {chosen === "aguardando_atendimento" && (
        <div><label className="label" htmlFor="priority">Prioridade validada</label>
          <select id="priority" name="priority" required className="field" defaultValue={priority ?? suggested}>
            {PRIORITIES.map((p) => <option key={p} value={p}>{PRIORITY_LABEL[p]}</option>)}
          </select></div>
      )}
      {chosen === "cancelada" && (
        <div><label className="label" htmlFor="justification">Justificativa (interna)</label><textarea id="justification" name="justification" required rows={2} maxLength={1000} className="field" /></div>
      )}
      <div><label className="label" htmlFor="message">Mensagem ao solicitante {needsMessage ? "(obrigatória)" : "(opcional)"}</label>
        <textarea id="message" name="message" rows={3} maxLength={2000} required={needsMessage} className="field" /></div>
    </ActionForm>
  );
}
