import Link from "next/link";
import { PriorityBadge, StatusBadge } from "@/components/ui";
import { deadlineState, fmtDate, fmtDateTime } from "@/lib/domain";
import type { Row } from "@/features/admin/queries";

export function Due({ r }: { r: Pick<Row, "status" | "confirmed_date" | "desired_date"> }) {
  const state = deadlineState(r);
  return (
    <span className="whitespace-nowrap">
      {fmtDate(r.confirmed_date ?? r.desired_date)}
      <span className="block text-xs text-muted">{r.confirmed_date ? "previsão confirmada" : "desejada"}</span>
      {state === "vencido" && <span className="badge border-brand-coral bg-brand-coral/15">Vencido</span>}
      {state === "proximo" && <span className="badge border-brand-orange bg-brand-orange/15">Próximo</span>}
    </span>
  );
}

/** Table on wide screens, cards on phones. */
export function RequestTable({ rows }: { rows: Row[] }) {
  return (<>
    <div className="hidden overflow-x-auto lg:block">
      <table className="table">
        <thead><tr>{["Protocolo", "Solicitante", "Setor", "Categoria", "Entrada", "Prazo", "Prioridade", "Status", "Responsável"].map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
        <tbody>{rows.map((r) => (
          <tr key={r.id} className="hover:bg-canvas">
            <td className="whitespace-nowrap"><Link className="link" href={`/admin/solicitacoes/${r.id}`}>{r.protocol}</Link>{r.position && <span className="block text-xs text-muted">{r.position}º na fila</span>}</td>
            <td>{r.requester_name}<span className="block max-w-52 truncate text-xs text-muted">{r.title}</span></td>
            <td>{r.department}</td><td>{r.category}</td><td className="whitespace-nowrap">{fmtDateTime(r.created_at)}</td>
            <td><Due r={r} /></td><td><PriorityBadge priority={r.validated_priority} /></td><td><StatusBadge status={r.status} /></td><td>{r.assignee ?? "—"}</td>
          </tr>
        ))}</tbody>
      </table>
    </div>
    <ul className="space-y-3 lg:hidden">{rows.map((r) => (
      <li key={r.id}><Link href={`/admin/solicitacoes/${r.id}`} className="block rounded-card border border-line p-3">
        <span className="flex justify-between gap-2 text-xs text-muted"><span>{r.protocol}</span><span>{fmtDateTime(r.created_at)}</span></span>
        <span className="block font-medium">{r.title}</span>
        <span className="block text-sm">{r.requester_name} · {r.department}</span>
        <span className="block text-xs text-muted">{r.category} · Resp.: {r.assignee ?? "—"}</span>
        <span className="mt-2 flex flex-wrap items-start gap-2"><StatusBadge status={r.status} /><PriorityBadge priority={r.validated_priority} /><span className="text-sm"><Due r={r} /></span></span>
      </Link></li>
    ))}</ul>
  </>);
}
