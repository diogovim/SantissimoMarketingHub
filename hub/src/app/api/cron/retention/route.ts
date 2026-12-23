import { timingSafeEqual } from "node:crypto";
import { fail, ok } from "@/lib/api";
import { cleanupAttachments } from "@/features/requests/attachments";

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const got = Buffer.from(req.headers.get("authorization") ?? ""), want = Buffer.from(`Bearer ${secret}`);
  if (!secret || got.length !== want.length || !timingSafeEqual(got, want)) return fail(401, "Não autorizado.");
  return ok({ removed: await cleanupAttachments() });
}
