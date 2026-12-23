// Shared by client and server. The database enforces the same rules (supabase/migrations/0002_rules.sql).
export const STATUSES = ["recebida","em_triagem","aguardando_informacoes","aguardando_atendimento","em_producao",
  "aguardando_aprovacao","pronta_retirada","finalizada","cancelada"] as const;
export type Status = (typeof STATUSES)[number];

export const STATUS_LABEL: Record<Status, string> = {
  recebida: "Recebida", em_triagem: "Em triagem", aguardando_informacoes: "Aguardando informações do solicitante",
  aguardando_atendimento: "Aguardando atendimento", em_producao: "Em produção",
  aguardando_aprovacao: "Aguardando aprovação", pronta_retirada: "Pronta para retirada",
  finalizada: "Finalizada", cancelada: "Cancelada",
};

export const TRANSITIONS: Record<Status, Status[]> = {
  recebida: ["em_triagem","cancelada"],
  em_triagem: ["aguardando_informacoes","aguardando_atendimento","cancelada"],
  aguardando_informacoes: ["em_triagem","cancelada"],
  aguardando_atendimento: ["em_producao","aguardando_informacoes","em_triagem","cancelada"],
  em_producao: ["aguardando_aprovacao","pronta_retirada","finalizada","aguardando_atendimento","aguardando_informacoes","cancelada"],
  aguardando_aprovacao: ["em_producao","pronta_retirada","finalizada","cancelada"],
  pronta_retirada: ["finalizada","em_producao","cancelada"],
  finalizada: [], cancelada: [],
};

export const PRIORITIES = ["baixa","normal","alta","urgente"] as const;
export type Priority = (typeof PRIORITIES)[number];
export const PRIORITY_LABEL: Record<Priority, string> = { baixa: "Baixa", normal: "Normal", alta: "Alta", urgente: "Urgente" };

export const CATEGORIES = [
  { id: 1, name: "Artes digitais e impressas" }, { id: 2, name: "Materiais gráficos" },
  { id: 3, name: "Divulgação e comunicação interna" }, { id: 4, name: "Fotografia e vídeos" },
  { id: 5, name: "Cobertura de eventos" }, { id: 6, name: "Publicações em redes sociais" }, { id: 7, name: "Outros" },
];

/** Extra, optional fields per category. Kept short on purpose. */
export const CATEGORY_FIELDS: Record<number, { key: string; label: string; type: "text" | "date" | "time" }[]> = {
  2: [{ key: "dimensoes", label: "Dimensões", type: "text" }, { key: "quantidade", label: "Quantidade", type: "text" },
      { key: "especificacoes", label: "Especificações (papel, acabamento…)", type: "text" }],
  4: [{ key: "data", label: "Data da captação", type: "date" }, { key: "horario", label: "Horário", type: "time" },
      { key: "local", label: "Local", type: "text" }],
  5: [{ key: "evento", label: "Nome do evento", type: "text" }, { key: "data", label: "Data do evento", type: "date" },
      { key: "horario", label: "Horário", type: "time" }, { key: "programacao", label: "Programação", type: "text" }],
  6: [{ key: "plataforma", label: "Plataforma", type: "text" }, { key: "data", label: "Data desejada da publicação", type: "date" }],
};
export const DETAIL_LABEL: Record<string, string> = Object.fromEntries(
  Object.values(CATEGORY_FIELDS).flat().map((f) => [f.key, f.key === "data" ? "Data" : f.label]));

export const TZ = "America/Sao_Paulo";
export const today = (now = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(now);
export const fmtDate = (iso: string | null | undefined) =>
  iso ? iso.slice(0, 10).split("-").reverse().join("/") : "—";
export const fmtDateTime = (d: string | Date) =>
  new Intl.DateTimeFormat("pt-BR", { timeZone: TZ, dateStyle: "short", timeStyle: "short" }).format(new Date(d));

export type Deadline = "vencido" | "proximo" | "ok" | "encerrada";
/** Confirmed forecast wins; otherwise the (unconfirmed) desired date. "Próximo" = up to 2 days. */
export function deadlineState(r: { status: Status; confirmed_date: string | null; desired_date: string }, now = today()): Deadline {
  if (r.status === "finalizada" || r.status === "cancelada") return "encerrada";
  const days = Math.round((Date.parse(r.confirmed_date ?? r.desired_date) - Date.parse(now)) / 864e5);
  return days < 0 ? "vencido" : days <= 2 ? "proximo" : "ok";
}
