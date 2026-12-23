import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { dashboard } from "@/features/admin/queries";
import { RequestTable } from "@/components/admin/request-table";
import { Empty } from "@/components/ui";
import { STATUSES, STATUS_LABEL } from "@/lib/domain";

export default async function Dashboard() {
  const me = await requireStaff();
  const d = await dashboard(me.id);
  const total = Object.values(d.counts).reduce((a, b) => a + (b ?? 0), 0);
  const max = Math.max(1, ...d.categories.map((c) => c.n));
  const card = (label: string, n: number, href: string, accent = "border-l-brand-turquoise") => (
    <Link key={label} href={href} className={`rounded-card border border-line border-l-4 bg-surface p-4 hover:border-brand-brown ${accent}`}>
      <span className="block text-2xl font-semibold text-brand-brown">{n}</span><span className="text-xs text-muted">{label}</span>
    </Link>
  );
  return (
    <div className="space-y-6">
      <h1>Visão geral</h1>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 lg:grid-cols-5">
        {card("Total de solicitações", total, "/admin/solicitacoes", "border-l-brand-brown")}
        {STATUSES.map((s) => card(STATUS_LABEL[s], d.counts[s] ?? 0, `/admin/solicitacoes?status=${s}`))}
        {card("Prazos vencidos", d.overdue, "/admin/solicitacoes?deadline=vencido", "border-l-brand-coral")}
        {card("Vencem em até 2 dias", d.soon, "/admin/solicitacoes?deadline=proximo", "border-l-brand-orange")}
      </div>
      {d.categories.length > 0 && (
        <section className="card">
          <h2 className="section-title mb-4">Demandas em aberto por categoria</h2>
          <ul className="space-y-2">{d.categories.map((c) => (
            <li key={c.name} className="grid grid-cols-[minmax(0,14rem)_1fr_2rem] items-center gap-3 text-sm">
              <span className="truncate">{c.name}</span><span className="h-2 rounded-full bg-brand-brown" style={{ width: `${(c.n / max) * 100}%` }} /><span className="text-right">{c.n}</span>
            </li>
          ))}</ul>
        </section>
      )}
      <section className="card">
        <h2 className="section-title mb-4">Solicitações recentes</h2>
        {d.recent.length ? <RequestTable rows={d.recent} /> : <Empty title="Nenhuma solicitação ainda" />}
      </section>
    </div>
  );
}
