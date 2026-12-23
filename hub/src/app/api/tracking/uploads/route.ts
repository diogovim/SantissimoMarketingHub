import { fail, ok, publicPost } from "@/lib/api";
import { asService } from "@/lib/db";
import { allow } from "@/lib/security";
import { authorize } from "@/features/tracking/access";
import { filesSchema } from "@/features/requests/schema";
import { prepareUploads } from "@/features/requests/attachments";

export const POST = publicPost(async (body) => {
  const a = await authorize(body);
  if (a.error) return a.error;
  const files = filesSchema.safeParse(body.files);
  if (!files.success || !files.data.length) return fail(422, files.error?.issues[0].message ?? "Selecione um arquivo.");
  if (!(await allow("uploads", 20, 3600, a.id))) return fail(429, "Muitos envios em pouco tempo.");
  const [r] = await asService((tx) => tx`select status from requests where id = ${a.id}`);
  if (r.status === "finalizada" || r.status === "cancelada") return fail(409, "Solicitação encerrada.");
  return ok({ uploads: await prepareUploads(a.id, files.data, null) });
});
