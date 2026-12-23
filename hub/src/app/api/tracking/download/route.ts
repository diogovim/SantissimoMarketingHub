import { z } from "zod";
import { fail, ok, publicPost } from "@/lib/api";
import { authorize } from "@/features/tracking/access";
import { downloadUrl } from "@/features/requests/attachments";

export const POST = publicPost(async (body) => {
  const a = await authorize(body);
  if (a.error) return a.error;
  const id = z.uuid().safeParse(body.attachmentId);
  const url = id.success ? await downloadUrl(a.id, id.data) : null;
  return url ? ok({ url }) : fail(404, "Arquivo não encontrado.");
});
