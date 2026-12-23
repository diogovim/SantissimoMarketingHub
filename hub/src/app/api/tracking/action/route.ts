import { z } from "zod";
import { fail, ok, publicPost } from "@/lib/api";
import { asService } from "@/lib/db";
import { allow } from "@/lib/security";
import { authorize } from "@/features/tracking/access";

const schema = z.object({ action: z.enum(["reply", "approve", "adjust"]), body: z.string().trim().max(2000).default("") });

export const POST = publicPost(async (raw) => {
  const a = await authorize(raw);
  if (a.error) return a.error;
  const p = schema.safeParse(raw);
  if (!p.success || (p.data.action !== "approve" && p.data.body.length < 3)) return fail(422, "Escreva sua mensagem.");
  if (!(await allow("action", 60, 3600, a.id))) return fail(429, "Muitas mensagens em pouco tempo.");
  await asService((tx) => tx`select requester_action(${a.protocol}, ${a.hash}, ${p.data.action}, ${p.data.body})`);
  return ok({ ok: true });
});
