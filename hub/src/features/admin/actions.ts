"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { asService, asStaff, publicMessage } from "@/lib/db";
import { requireAdmin, requireStaff } from "@/lib/auth";
import { supabaseServer } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { allow, hashToken, newToken } from "@/lib/security";
import { isConfigured, siteUrl } from "@/lib/env";
import { PRIORITIES, STATUSES } from "@/lib/domain";
import { filesSchema } from "@/features/requests/schema";
import { cleanupAttachments, confirmUploads, downloadUrl, prepareUploads, type Upload } from "@/features/requests/attachments";

export type State = { error?: string; success?: string; link?: string } | null;
const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const uuid = z.uuid();

async function guarded(fn: () => Promise<State>): Promise<State> {
  try { return await fn(); }
  catch (e) {
    if ((e as { digest?: string }).digest?.startsWith("NEXT_")) throw e; // redirects
    if (e instanceof z.ZodError) return { error: e.issues[0].message };
    const msg = publicMessage(e);
    if (!msg) console.error("admin action failed", (e as Error).message);
    return { error: msg ?? "Não foi possível concluir. Tente novamente." };
  }
}
const done = (success: string): State => { revalidatePath("/admin", "layout"); return { success }; };

// ---------- authentication ----------
export async function signIn(_: State, f: FormData): Promise<State> {
  return guarded(async () => {
    if (!isConfigured()) return { error: "Sistema ainda não configurado." };
    const email = str(f, "email").toLowerCase();
    if (!(await allow("login", 10, 900, email))) return { error: "Muitas tentativas. Aguarde 15 minutos." };
    const supabase = await supabaseServer();
    const { data, error } = await supabase.auth.signInWithPassword({ email, password: String(f.get("password") ?? "") });
    if (error) return { error: error.status && error.status >= 500 ? "Serviço de login indisponível." : "E-mail ou senha incorretos." };
    const rows = await asStaff(data.user.id, (tx) => tx`select 1 from profiles where id = ${data.user.id} and active`);
    if (!rows.length) { await supabase.auth.signOut(); return { error: "Este usuário não tem acesso ao painel." }; }
    redirect("/admin");
  });
}
export async function signOut() {
  await (await supabaseServer()).auth.signOut();
  redirect("/admin/login");
}
export async function requestPasswordReset(_: State, f: FormData): Promise<State> {
  return guarded(async () => {
    const email = z.email("Informe um e-mail válido.").parse(str(f, "email").toLowerCase());
    if (!(await allow("reset", 5, 3600, email))) return { error: "Muitas tentativas. Tente mais tarde." };
    const { error } = await (await supabaseServer()).auth.resetPasswordForEmail(email, { redirectTo: `${siteUrl()}/auth/confirm` });
    if (error) console.error("reset e-mail", error.message);
    // Same answer either way: do not reveal which e-mails exist.
    return { success: "Se o e-mail tiver acesso, você receberá um link para criar uma nova senha." };
  });
}
export async function setPassword(_: State, f: FormData): Promise<State> {
  return guarded(async () => {
    await requireStaff();
    const password = String(f.get("password") ?? "");
    if (password.length < 10) return { error: "Use ao menos 10 caracteres." };
    if (password !== String(f.get("confirm") ?? "")) return { error: "As senhas não conferem." };
    const { error } = await (await supabaseServer()).auth.updateUser({ password });
    if (error) return { error: "Não foi possível alterar a senha. Escolha uma senha diferente da anterior." };
    return { success: "Senha definida." };
  });
}

// ---------- requests ----------
export async function changeStatus(id: string, _: State, f: FormData): Promise<State> {
  return guarded(async () => {
    const me = await requireStaff();
    uuid.parse(id);
    const status = z.enum(STATUSES, "Escolha o novo status.").parse(str(f, "status"));
    const message = z.string().max(2000).parse(str(f, "message")), justification = z.string().max(1000).parse(str(f, "justification"));
    const priority = str(f, "priority") ? z.enum(PRIORITIES).parse(str(f, "priority")) : null;
    await asStaff(me.id, async (tx) => {
      const rows = await tx`update requests set status = ${status},
        validated_priority = coalesce(${priority}::request_priority, validated_priority) where id = ${id} returning id`;
      if (!rows.length) throw Object.assign(new Error("Solicitação não encontrada"), { code: "P0002" });
      if (message) await tx`insert into public_messages (request_id, author_kind, author_id, body) values (${id}, 'equipe', ${me.id}, ${message})`;
    }, { ...(message ? { public_message: message } : {}), ...(justification ? { justification } : {}) });
    return done("Status atualizado.");
  });
}
export async function updateManagement(id: string, _: State, f: FormData): Promise<State> {
  return guarded(async () => {
    const me = await requireStaff();
    uuid.parse(id);
    const priority = str(f, "priority") ? z.enum(PRIORITIES).parse(str(f, "priority")) : null;
    const assignee = str(f, "assignee") ? uuid.parse(str(f, "assignee")) : null;
    const forecast = str(f, "confirmed_date") ? z.iso.date("Data inválida.").parse(str(f, "confirmed_date")) : null;
    const pickup = f.get("needs_pickup") === "on", justification = str(f, "justification").slice(0, 1000);
    await asStaff(me.id, (tx) => tx`update requests set validated_priority = coalesce(${priority}::request_priority, validated_priority),
      assignee_id = ${assignee}, confirmed_date = ${forecast}, needs_pickup = ${pickup} where id = ${id}`,
      justification ? { justification } : {});
    return done("Alterações salvas.");
  });
}
export async function addNote(id: string, _: State, f: FormData): Promise<State> {
  return guarded(async () => {
    const me = await requireStaff();
    const body = z.string().min(1, "Escreva a observação.").max(4000).parse(str(f, "body"));
    await asStaff(me.id, (tx) => tx`insert into request_internal_notes (request_id, author_id, body) values (${uuid.parse(id)}, ${me.id}, ${body})`);
    return done("Observação interna registrada.");
  });
}
export async function sendMessage(id: string, _: State, f: FormData): Promise<State> {
  return guarded(async () => {
    const me = await requireStaff();
    const body = z.string().min(1, "Escreva a mensagem.").max(2000).parse(str(f, "body"));
    await asStaff(me.id, (tx) => tx`insert into public_messages (request_id, author_kind, author_id, body) values (${uuid.parse(id)}, 'equipe', ${me.id}, ${body})`);
    return done("Mensagem publicada no acompanhamento.");
  });
}
export async function regenerateLink(id: string): Promise<State> {
  return guarded(async () => {
    const me = await requireStaff();
    const token = newToken();
    const protocol = await asStaff(me.id, async (tx) => {
      await tx`select rotate_token(${uuid.parse(id)}, ${hashToken(token)})`;
      return (await tx`select protocol from requests where id = ${id}`)[0].protocol as string;
    });
    revalidatePath("/admin", "layout");
    return { success: "Novo link criado. O anterior deixou de funcionar. Copie agora.", link: `${siteUrl()}/acompanhar/${protocol}#t=${token}` };
  });
}
export async function staffPrepareUploads(id: string, files: { name: string; size: number }[]): Promise<{ uploads?: Upload[]; error?: string }> {
  const me = await requireStaff();
  const parsed = filesSchema.safeParse(files);
  if (!parsed.success || !parsed.data.length) return { error: parsed.error?.issues[0].message ?? "Selecione um arquivo." };
  try { return { uploads: await prepareUploads(uuid.parse(id), parsed.data, me.id) }; }
  catch (e) { console.error("staff upload", (e as Error).message); return { error: publicMessage(e) ?? "Falha ao preparar o envio." }; }
}
export async function staffConfirmUploads(id: string, ids: string[]) {
  const me = await requireStaff();
  const r = await confirmUploads(uuid.parse(id), z.array(uuid).max(5).parse(ids), me.id);
  revalidatePath("/admin", "layout");
  return r;
}
export async function staffDownload(id: string, attachmentId: string) {
  await requireStaff();
  return downloadUrl(uuid.parse(id), uuid.parse(attachmentId));
}

// ---------- announcements ----------
export async function setHighDemand(_: State, f: FormData): Promise<State> {
  return guarded(async () => {
    const me = await requireStaff();
    const message = z.string().min(5, "Escreva o aviso.").max(500).parse(str(f, "message"));
    await asStaff(me.id, (tx) => tx`update system_settings set high_demand_active = ${f.get("active") === "on"}, high_demand_message = ${message}`);
    return done("Aviso de alta demanda atualizado.");
  });
}
export async function createAnnouncement(_: State, f: FormData): Promise<State> {
  return guarded(async () => {
    const me = await requireStaff();
    const title = z.string().min(2, "Informe o título.").max(120).parse(str(f, "title"));
    const body = z.string().min(2, "Escreva o comunicado.").max(1000).parse(str(f, "body"));
    await asStaff(me.id, (tx) => tx`insert into announcements (title, body, created_by) values (${title}, ${body}, ${me.id})`);
    return done("Comunicado publicado.");
  });
}
export async function toggleAnnouncement(id: string, active: boolean): Promise<void> {
  const me = await requireStaff();
  await asStaff(me.id, (tx) => tx`update announcements set active = ${active} where id = ${uuid.parse(id)}`);
  revalidatePath("/admin", "layout");
}

// ---------- settings (admin) ----------
export async function saveSettings(_: State, f: FormData): Promise<State> {
  return guarded(async () => {
    const me = await requireAdmin();
    const url = str(f, "contact_url") || null;
    if (url && !/^(https:\/\/|mailto:|tel:)\S+$/i.test(url)) return { error: "O canal deve começar com https://, mailto: ou tel:." };
    const months = str(f, "retention_months") ? z.coerce.number().int().min(1, "Mínimo de 1 mês.").max(120).parse(str(f, "retention_months")) : null;
    await asStaff(me.id, (tx) => tx`update system_settings set contact_label = ${str(f, "contact_label").slice(0, 60) || null},
      contact_url = ${url}, service_guidelines = ${str(f, "service_guidelines").slice(0, 2000) || null}, retention_months = ${months}`);
    return done("Configurações salvas.");
  });
}
export async function saveDepartment(_: State, f: FormData): Promise<State> {
  return guarded(async () => {
    const me = await requireAdmin();
    const name = z.string().min(2, "Informe o nome do setor.").max(80).parse(str(f, "name"));
    await asStaff(me.id, (tx) => tx`insert into departments (name) values (${name})`);
    return done("Setor cadastrado.");
  });
}
export async function toggleDepartment(id: string, active: boolean): Promise<void> {
  const me = await requireAdmin();
  await asStaff(me.id, (tx) => tx`update departments set active = ${active} where id = ${uuid.parse(id)}`);
  revalidatePath("/admin", "layout");
}
export async function toggleCategory(id: number, active: boolean): Promise<void> {
  const me = await requireAdmin();
  await asStaff(me.id, (tx) => tx`update request_categories set active = ${active} where id = ${z.number().int().parse(id)}`);
  revalidatePath("/admin", "layout");
}
export async function inviteUser(_: State, f: FormData): Promise<State> {
  return guarded(async () => {
    const me = await requireAdmin();
    const email = z.email("E-mail inválido.").parse(str(f, "email").toLowerCase());
    const name = z.string().min(2, "Informe o nome.").max(120).parse(str(f, "full_name"));
    const role = z.enum(["admin", "membro"]).parse(str(f, "role"));
    const { data, error } = await supabaseAdmin().auth.admin.inviteUserByEmail(email, { redirectTo: `${siteUrl()}/auth/confirm` });
    if (error) return { error: error.status === 422 ? "Já existe um usuário com esse e-mail." : "Não foi possível enviar o convite. Verifique o e-mail (SMTP) no Supabase." };
    try {
      await asStaff(me.id, (tx) => tx`insert into profiles (id, full_name, role) values (${data.user.id}, ${name}, ${role})`);
    } catch (e) { // do not leave a login without a profile behind
      await supabaseAdmin().auth.admin.deleteUser(data.user.id);
      throw e;
    }
    return done("Convite enviado.");
  });
}
export async function updateUser(id: string, _: State, f: FormData): Promise<State> {
  return guarded(async () => {
    const me = await requireAdmin();
    const role = z.enum(["admin", "membro"]).parse(str(f, "role")), active = f.get("active") === "on";
    await asStaff(me.id, (tx) => tx`update profiles set role = ${role}, active = ${active} where id = ${uuid.parse(id)}`);
    return done("Usuário atualizado.");
  });
}
export async function runCleanup(): Promise<State> {
  return guarded(async () => {
    await requireAdmin();
    // Touch the service connection first so configuration errors surface clearly.
    await asService((tx) => tx`select 1`);
    return done(`${await cleanupAttachments()} arquivo(s) removido(s).`);
  });
}
