import "server-only";
import { asService } from "@/lib/db";
import { allow, hashToken } from "@/lib/security";
import { fail } from "@/lib/api";
import { credentialsSchema } from "@/features/requests/schema";

/** Verifies protocol + token on the server for every public operation. */
export async function authorize(body: Record<string, unknown>) {
  const c = credentialsSchema.safeParse(body);
  const notFound = () => fail(404, "Link inválido ou substituído. Peça um novo link ao Marketing.");
  if (!c.success) return { error: notFound() };
  if (!(await allow("tracking", 900, 600))) return { error: fail(429, "Muitas consultas. Aguarde alguns minutos.") };
  const hash = hashToken(c.data.token);
  const [row] = await asService((tx) => tx`select request_by_token(${c.data.protocol}, ${hash}) as id`);
  return row.id ? { id: row.id as string, protocol: c.data.protocol, hash } : { error: notFound() };
}
