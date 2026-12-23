import "server-only";
import { asStaff, type Tx } from "@/lib/db";
import { PRIORITIES, STATUSES, today, type Priority, type Status } from "@/lib/domain";

export type Row = {
  id: string; protocol: string; requester_name: string; department: string; category: string; title: string;
  created_at: Date; desired_date: string; confirmed_date: string | null; suggested_priority: Priority;
  validated_priority: Priority | null; status: Status; assignee: string | null; position: number | null;
};
export type Filters = Partial<Record<"q" | "status" | "priority" | "category" | "department" | "assignee" | "from" | "to" | "deadline", string>>;
export const PAGE_SIZE = 25;

const isUuid = (s?: string) => !!s && /^[0-9a-f-]{36}$/i.test(s);
const isDate = (s?: string) => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
const open = (tx: Tx) => tx`r.status not in ('finalizada','cancelada')`;

/** Only whitelisted values reach the query, always as parameters. */
function where(tx: Tx, f: Filters) {
  const c = [tx`true`];
  const q = f.q?.trim().slice(0, 80).replace(/[\\%_]/g, "\\$&");
  if (q) c.push(tx`(r.protocol ilike ${"%" + q + "%"} or r.requester_name ilike ${"%" + q + "%"})`);
  if (STATUSES.includes(f.status as Status)) c.push(tx`r.status = ${f.status!}::request_status`);
  if (PRIORITIES.includes(f.priority as Priority)) c.push(tx`r.validated_priority = ${f.priority!}::request_priority`);
  if (f.priority === "sem") c.push(tx`r.validated_priority is null`);
  if (f.category && /^[1-7]$/.test(f.category)) c.push(tx`r.category_id = ${Number(f.category)}`);
  if (isUuid(f.department)) c.push(tx`r.department_id = ${f.department!}`);
  if (isUuid(f.assignee)) c.push(tx`r.assignee_id = ${f.assignee!}`);
  if (f.assignee === "none") c.push(tx`r.assignee_id is null`);
  if (isDate(f.from)) c.push(tx`(r.created_at at time zone 'America/Sao_Paulo')::date >= ${f.from!}::date`);
  if (isDate(f.to)) c.push(tx`(r.created_at at time zone 'America/Sao_Paulo')::date <= ${f.to!}::date`);
  const due = tx`coalesce(r.confirmed_date, r.desired_date)`;
  if (f.deadline === "vencido") c.push(tx`${open(tx)} and ${due} < ${today()}::date`);
  if (f.deadline === "proximo") c.push(tx`${open(tx)} and ${due} between ${today()}::date and ${today()}::date + 2`);
  return c.reduce((a, b) => tx`${a} and ${b}`);
}

const columns = (tx: Tx) => tx`r.id, r.protocol, r.requester_name, d.name as department, c.name as category, r.title,
  r.created_at, r.desired_date, r.confirmed_date, r.suggested_priority, r.validated_priority, r.status,
  p.full_name as assignee, q.position
  from requests r join departments d on d.id = r.department_id join request_categories c on c.id = r.category_id
  left join profiles p on p.id = r.assignee_id left join queue_positions q on q.request_id = r.id`;

export function listRequests(uid: string, f: Filters, page: number) {
  return asStaff(uid, async (tx) => {
    const rows = (await tx`select ${columns(tx)} where ${where(tx, f)}
      order by ${f.status === "aguardando_atendimento" ? tx`q.position` : tx`r.created_at desc`}
      limit ${PAGE_SIZE} offset ${(page - 1) * PAGE_SIZE}`) as unknown as Row[];
    const [{ total }] = await tx`select count(*)::int as total from requests r where ${where(tx, f)}`;
    return { rows: [...rows], total: total as number };
  });
}

export function filterOptions(uid: string) {
  return asStaff(uid, async (tx) => ({
    departments: [...(await tx`select id, name, active from departments order by name`)] as unknown as { id: string; name: string; active: boolean }[],
    team: [...(await tx`select id, full_name, role, active from profiles order by full_name`)] as unknown as { id: string; full_name: string; role: "admin" | "membro"; active: boolean }[],
  }));
}

export function dashboard(uid: string) {
  return asStaff(uid, async (tx) => {
    const counts = await tx`select status, count(*)::int as n from requests group by status`;
    const [due] = await tx`select
      count(*) filter (where coalesce(r.confirmed_date, r.desired_date) < ${today()}::date)::int as overdue,
      count(*) filter (where coalesce(r.confirmed_date, r.desired_date) between ${today()}::date and ${today()}::date + 2)::int as soon
      from requests r where ${open(tx)}`;
    const categories = [...(await tx`select c.name, count(*)::int as n from requests r join request_categories c on c.id = r.category_id
      where ${open(tx)} group by c.name order by n desc`)] as unknown as { name: string; n: number }[];
    const recent = [...(await tx`select ${columns(tx)} order by r.created_at desc limit 8`)] as unknown as Row[];
    return { counts: Object.fromEntries(counts.map((c) => [c.status, c.n])) as Partial<Record<Status, number>>,
      overdue: due.overdue as number, soon: due.soon as number, categories, recent };
  });
}

export function requestDetail(uid: string, id: string) {
  if (!isUuid(id)) return Promise.resolve(null);
  return asStaff(uid, async (tx) => {
    const [r] = await tx`select r.id, r.protocol, r.requester_name, r.requester_contact, r.title, r.description, r.deadline_reason,
      r.details, r.desired_date, r.confirmed_date, r.suggested_priority, r.validated_priority, r.status, r.needs_pickup,
      r.assignee_id, r.created_at, d.name as department, c.name as category, q.position
      from requests r join departments d on d.id = r.department_id join request_categories c on c.id = r.category_id
      left join queue_positions q on q.request_id = r.id where r.id = ${id}`;
    if (!r) return null;
    const attachments = await tx`select id, file_name, size_bytes, origin, created_at from request_attachments where request_id = ${id} and ready order by created_at`;
    const notes = await tx`select n.id, n.body, n.created_at, p.full_name from request_internal_notes n join profiles p on p.id = n.author_id where n.request_id = ${id} order by n.created_at desc`;
    const messages = await tx`select m.id, m.body, m.created_at, m.author_kind, p.full_name from public_messages m left join profiles p on p.id = m.author_id where m.request_id = ${id} order by m.created_at`;
    const history = await tx`select h.id, h.event, h.from_value, h.to_value, h.actor_kind, h.justification, h.visible_to_requester, h.created_at, p.full_name
      from request_history h left join profiles p on p.id = h.actor_id where h.request_id = ${id} order by h.created_at desc, h.id desc`;
    return {
      request: r as unknown as Row & { requester_contact: string; description: string; deadline_reason: string; details: Record<string, string>; needs_pickup: boolean; assignee_id: string | null },
      attachments: [...attachments] as unknown as { id: string; file_name: string; size_bytes: number; origin: string; created_at: Date }[],
      notes: [...notes] as unknown as { id: string; body: string; created_at: Date; full_name: string }[],
      messages: [...messages] as unknown as { id: string; body: string; created_at: Date; author_kind: string; full_name: string | null }[],
      history: [...history] as unknown as { id: string; event: string; from_value: string | null; to_value: string | null; actor_kind: string; justification: string | null; visible_to_requester: boolean; created_at: Date; full_name: string | null }[],
    };
  });
}
