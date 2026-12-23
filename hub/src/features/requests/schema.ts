import { z } from "zod";
import { CATEGORY_FIELDS, PRIORITIES, today } from "@/lib/domain";
import { MAX_FILES, checkFileMeta } from "@/lib/files";

const text = (min: number, max: number, label: string) =>
  z.string({ error: `Informe ${label}.` }).trim().min(min, `Informe ${label} (mínimo de ${min} caracteres).`)
    .max(max, `Máximo de ${max} caracteres.`);

export const filesSchema = z.array(z.object({ name: z.string().min(1).max(180), size: z.number().int() }))
  .max(MAX_FILES, `Envie no máximo ${MAX_FILES} arquivos por vez.`)
  .superRefine((files, ctx) => {
    for (const f of files) { const e = checkFileMeta(f); if (e) ctx.addIssue({ code: "custom", message: e }); }
  });

export const requestSchema = z.object({
  requester_name: text(3, 120, "seu nome completo"),
  requester_contact: text(3, 160, "um contato (WhatsApp, ramal ou e-mail)"),
  department_id: z.uuid("Selecione o setor."),
  category_id: z.coerce.number({ error: "Selecione a categoria." }).int().min(1, "Selecione a categoria.").max(7),
  title: text(3, 120, "o título da demanda"),
  description: text(10, 4000, "a descrição"),
  desired_date: z.iso.date("Informe a data desejada.").refine((d) => d >= today(), "A data desejada não pode estar no passado."),
  deadline_reason: text(3, 500, "a justificativa do prazo"),
  suggested_priority: z.enum(PRIORITIES, "Selecione a prioridade sugerida."),
  details: z.record(z.string(), z.string().trim().max(500)).default({}),
}).transform((v) => {
  const allowed = new Set((CATEGORY_FIELDS[v.category_id] ?? []).map((f) => f.key));
  return { ...v, details: Object.fromEntries(Object.entries(v.details).filter(([k, x]) => allowed.has(k) && x)) };
});

export const credentialsSchema = z.object({
  protocol: z.string().regex(/^MKT-\d{4}-\d{4,}$/),
  token: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
});

export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const i of error.issues) out[String(i.path[0] ?? "form")] ??= i.message;
  return out;
}
