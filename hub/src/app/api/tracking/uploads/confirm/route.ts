import { z } from "zod";
import { fail, ok, publicPost } from "@/lib/api";
import { authorize } from "@/features/tracking/access";
import { confirmUploads } from "@/features/requests/attachments";

export const POST = publicPost(async (body) => {
  const a = await authorize(body);
  if (a.error) return a.error;
  const ids = z.array(z.uuid()).min(1).max(5).safeParse(body.ids);
  if (!ids.success) return fail(422, "Requisição inválida.");
  return ok(await confirmUploads(a.id, ids.data, null));
});
