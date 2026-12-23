import { requireStaff } from "@/lib/auth";
import { asStaff } from "@/lib/db";
import { createAnnouncement, setHighDemand, toggleAnnouncement } from "@/features/admin/actions";
import { ActionForm } from "@/components/admin/action-form";
import { Empty } from "@/components/ui";
import { fmtDateTime } from "@/lib/domain";

export default async function Announcements() {
  const me = await requireStaff();
  const { s, list } = await asStaff(me.id, async (tx) => ({
    s: (await tx`select high_demand_active, high_demand_message from system_settings`)[0],
    list: [...(await tx`select id, title, body, active, created_at from announcements order by created_at desc limit 50`)],
  }));
  return (
    <div className="space-y-5">
      <h1>Comunicados</h1>
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="card space-y-3"><h2>Aviso de alta demanda</h2>
          <ActionForm fieldsKey={String(s.high_demand_active) + s.high_demand_message} action={setHighDemand} submit="Salvar aviso">
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={s.high_demand_active} className="size-4 accent-brand-brown" /> Mostrar no acompanhamento</label>
            <label className="label" htmlFor="hd">Texto do aviso</label><textarea id="hd" name="message" className="field" rows={3} maxLength={500} defaultValue={s.high_demand_message} />
          </ActionForm>
        </section>
        <section className="card space-y-3"><h2>Novo comunicado geral</h2>
          <ActionForm action={createAnnouncement} submit="Publicar">
            <label className="label" htmlFor="t">Título</label><input id="t" name="title" className="field" maxLength={120} required />
            <label className="label" htmlFor="b">Texto</label><textarea id="b" name="body" className="field" rows={3} maxLength={1000} required />
          </ActionForm>
        </section>
      </div>
      <section className="card">
        <h2 className="section-title mb-3">Publicados</h2>
        {list.length === 0 && <Empty title="Nenhum comunicado" />}
        <ul className="divide-y divide-line">{list.map((a) => (
          <li key={a.id} className="flex flex-wrap items-center gap-3 py-3">
            <div className="mr-auto min-w-0"><p className="font-medium">{a.title} <span className="badge border-line">{a.active ? "Ativo" : "Oculto"}</span></p><p className="break-words text-sm">{a.body}</p><p className="text-xs text-muted">{fmtDateTime(a.created_at)}</p></div>
            <form action={toggleAnnouncement.bind(null, a.id, !a.active)}><button className="btn btn-secondary btn-sm">{a.active ? "Ocultar" : "Reativar"}</button></form>
          </li>
        ))}</ul>
      </section>
    </div>
  );
}
