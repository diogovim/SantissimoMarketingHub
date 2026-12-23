import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { PAGE_SIZE, filterOptions, listRequests, type Filters } from "@/features/admin/queries";
import { RequestTable } from "@/components/admin/request-table";
import { Empty } from "@/components/ui";
import { CATEGORIES, PRIORITIES, PRIORITY_LABEL, STATUSES, STATUS_LABEL } from "@/lib/domain";

export default async function Requests({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const me = await requireStaff();
  const raw = await searchParams;
  const f = Object.fromEntries(Object.entries(raw).filter(([, v]) => typeof v === "string" && v)) as Filters & { page?: string };
  const page = Math.max(1, Math.min(10000, Number(f.page) || 1));
  const [{ rows, total }, opts] = await Promise.all([listRequests(me.id, f, page), filterOptions(me.id)]);
  const select = (name: keyof Filters, label: string, options: [string, string][]) => (
    <label className="text-xs text-muted">{label}
      <select name={name} defaultValue={f[name] ?? ""} className="field mt-1"><option value="">Todos</option>{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
    </label>
  );
  const href = (p: number) => `?${new URLSearchParams({ ...(f as Record<string, string>), page: String(p) })}`;
  return (
    <div className="space-y-5">
      <h1>Solicitações</h1>
      <form key={JSON.stringify(f)} className="card space-y-3" method="get">
        <label className="text-xs text-muted">Protocolo ou nome do solicitante<input name="q" defaultValue={f.q ?? ""} className="field mt-1" type="search" /></label>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {select("status", "Status", STATUSES.map((s) => [s, STATUS_LABEL[s]]))}
          {select("priority", "Prioridade validada", [["sem", "A validar"], ...PRIORITIES.map((p) => [p, PRIORITY_LABEL[p]] as [string, string])])}
          {select("category", "Categoria", CATEGORIES.map((c) => [String(c.id), c.name]))}
          {select("department", "Setor", opts.departments.map((d) => [d.id, d.name]))}
          {select("assignee", "Responsável", [["none", "Sem responsável"], ...opts.team.map((t) => [t.id, t.full_name] as [string, string])])}
          {select("deadline", "Prazo", [["vencido", "Vencido"], ["proximo", "Até 2 dias"]])}
          <label className="text-xs text-muted">Entrada de<input type="date" name="from" defaultValue={f.from ?? ""} className="field mt-1" /></label>
          <label className="text-xs text-muted">até<input type="date" name="to" defaultValue={f.to ?? ""} className="field mt-1" /></label>
        </div>
        <div className="flex gap-2"><button className="btn btn-primary btn-sm">Filtrar</button><Link href="/admin/solicitacoes" className="btn btn-ghost btn-sm">Limpar</Link></div>
      </form>
      <section className="card">
        <p className="mb-3 text-sm text-muted">{total} resultado(s){f.status === "aguardando_atendimento" && " · em ordem da fila"}</p>
        {rows.length ? <RequestTable rows={rows} /> : <Empty title="Nenhum resultado">Ajuste os filtros ou a pesquisa.</Empty>}
        {total > PAGE_SIZE && (
          <nav className="mt-4 flex items-center justify-between text-sm" aria-label="Paginação">
            {page > 1 ? <Link className="btn btn-secondary btn-sm" href={href(page - 1)}>Anterior</Link> : <span />}
            <span>Página {page} de {Math.ceil(total / PAGE_SIZE)}</span>
            {page * PAGE_SIZE < total ? <Link className="btn btn-secondary btn-sm" href={href(page + 1)}>Próxima</Link> : <span />}
          </nav>
        )}
      </section>
    </div>
  );
}
