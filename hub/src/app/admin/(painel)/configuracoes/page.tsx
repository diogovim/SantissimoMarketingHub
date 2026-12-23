import { requireAdmin } from "@/lib/auth";
import { asStaff } from "@/lib/db";
import { filterOptions } from "@/features/admin/queries";
import { inviteUser, runCleanup, saveDepartment, saveSettings, toggleCategory, toggleDepartment, updateUser } from "@/features/admin/actions";
import { ActionForm } from "@/components/admin/action-form";

export default async function Settings() {
  const me = await requireAdmin();
  const [{ departments, team }, { s, categories }] = await Promise.all([filterOptions(me.id), asStaff(me.id, async (tx) => ({
    s: (await tx`select contact_label, contact_url, service_guidelines, retention_months from system_settings`)[0],
    categories: [...(await tx`select id, name, active from request_categories order by sort`)],
  }))]);
  return (
    <div className="space-y-5">
      <h1>Configurações</h1>
      <section className="card space-y-4"><h2 className="section-title">Equipe</h2>
        <ul className="divide-y divide-line">{team.map((u) => (
          <li key={u.id} className="py-3">
            <p className="font-medium">{u.full_name}{u.id === me.id && " (você)"}</p>
            <ActionForm fieldsKey={u.role + u.active} action={updateUser.bind(null, u.id)} submit="Salvar" variant="secondary" className="flex flex-wrap items-center gap-3">
              <select name="role" aria-label={`Perfil de ${u.full_name}`} defaultValue={u.role} className="field !w-auto"><option value="membro">Membro da equipe</option><option value="admin">Administrador</option></select>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={u.active} className="size-4 accent-brand-brown" /> Ativo</label>
            </ActionForm>
          </li>
        ))}</ul>
        <ActionForm action={inviteUser} submit="Enviar convite">
          <h3>Convidar pessoa</h3>
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="text-sm">Nome<input name="full_name" className="field" required maxLength={120} /></label>
            <label className="text-sm">E-mail<input name="email" type="email" className="field" required /></label>
            <label className="text-sm">Perfil<select name="role" className="field"><option value="membro">Membro da equipe</option><option value="admin">Administrador</option></select></label>
          </div>
        </ActionForm>
      </section>
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="card space-y-3"><h2 className="section-title">Setores</h2>
          {departments.length === 0 && <p className="text-sm text-muted">Cadastre os setores para liberar o formulário.</p>}
          <ul className="divide-y divide-line">{departments.map((d) => (
            <li key={d.id} className="flex items-center gap-3 py-2 text-sm"><span className={`mr-auto ${d.active ? "" : "text-muted line-through"}`}>{d.name}</span>
              <form action={toggleDepartment.bind(null, d.id, !d.active)}><button className="btn btn-ghost btn-sm">{d.active ? "Desativar" : "Ativar"}</button></form></li>
          ))}</ul>
          <ActionForm action={saveDepartment} submit="Adicionar setor" variant="secondary">
            <label className="label" htmlFor="dept">Novo setor</label><input id="dept" name="name" className="field" maxLength={80} required />
          </ActionForm>
        </section>
        <section className="card space-y-3"><h2 className="section-title">Categorias</h2>
          <ul className="divide-y divide-line">{categories.map((c) => (
            <li key={c.id} className="flex items-center gap-3 py-2 text-sm"><span className={`mr-auto ${c.active ? "" : "text-muted line-through"}`}>{c.name}</span>
              <form action={toggleCategory.bind(null, c.id, !c.active)}><button className="btn btn-ghost btn-sm">{c.active ? "Desativar" : "Ativar"}</button></form></li>
          ))}</ul>
        </section>
      </div>
      <section className="card space-y-3"><h2 className="section-title">Institucional e retenção</h2>
        <ActionForm fieldsKey={JSON.stringify(s)} action={saveSettings} submit="Salvar configurações">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm">Texto do botão de contato<input name="contact_label" className="field" maxLength={60} defaultValue={s.contact_label ?? ""} /></label>
            <label className="text-sm">Canal oficial (https://, mailto: ou tel:)<input name="contact_url" className="field" defaultValue={s.contact_url ?? ""} /></label>
          </div>
          <label className="block text-sm">Orientações adicionais na página inicial<textarea name="service_guidelines" className="field" rows={3} maxLength={2000} defaultValue={s.service_guidelines ?? ""} /></label>
          <label className="block text-sm">Excluir anexos após (meses do encerramento)<input name="retention_months" type="number" min={1} max={120} className="field !w-40" defaultValue={s.retention_months ?? ""} /></label>
          <p className="hint">Deixe em branco para não excluir. Defina somente após validar com o responsável pela LGPD.</p>
        </ActionForm>
        <ActionForm action={runCleanup} submit="Executar limpeza agora" variant="danger" confirmText="Excluir definitivamente os arquivos vencidos e envios abandonados?" />
      </section>
    </div>
  );
}
