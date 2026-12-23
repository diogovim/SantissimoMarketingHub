import { fail, ok, publicPost } from "@/lib/api";
import { asService } from "@/lib/db";
import { allow, hashToken, newToken, verifyTurnstile } from "@/lib/security";
import { fieldErrors, filesSchema, requestSchema } from "@/features/requests/schema";
import { prepareUploads, type Upload } from "@/features/requests/attachments";

export const POST = publicPost(async (body) => {
  if (body.website) return fail(400, "Não foi possível enviar."); // honeypot
  const parsed = requestSchema.safeParse(body.data);
  const files = filesSchema.safeParse(body.files ?? []);
  if (!parsed.success) return fail(422, "Revise os campos destacados.", fieldErrors(parsed.error));
  if (!files.success) return fail(422, files.error.issues[0].message, { files: files.error.issues[0].message });
  if (!(await allow("create", 30, 3600))) return fail(429, "Muitos envios em pouco tempo. Aguarde alguns minutos.");
  if (!(await verifyTurnstile(body.turnstile))) return fail(400, "Não foi possível validar o envio. Recarregue a página.");

  const token = newToken();
  const [row] = await asService((tx) => tx`select * from create_request(${hashToken(token)}, ${tx.json(parsed.data)})`);
  // The request is already saved: an upload problem must not lose the protocol and link.
  let uploads: Upload[] = [], uploadError = false;
  try { uploads = await prepareUploads(row.id, files.data, null); }
  catch (e) { uploadError = true; console.error("upload prepare failed", (e as Error).message); }
  return ok({ protocol: row.protocol, token, createdAt: row.created_at, uploads, uploadError });
});
