import { ok, publicPost } from "@/lib/api";
import { asService } from "@/lib/db";
import { authorize } from "@/features/tracking/access";

export const POST = publicPost(async (body) => {
  const a = await authorize(body);
  if (a.error) return a.error;
  return ok(await asService(async (tx) => {
    const [{ t }] = await tx`select get_tracking(${a.protocol}, ${a.hash}) as t`;
    const announcements = await tx`select id, title, body from announcements where active order by created_at desc limit 5`;
    const [s] = await tx`select contact_label, contact_url, high_demand_active, high_demand_message from system_settings`;
    return { request: t, announcements, settings: s };
  }));
});
