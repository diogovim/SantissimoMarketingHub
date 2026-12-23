import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { supabaseServer } from "./supabase/server";
import { asStaff } from "./db";
import { isConfigured } from "./env";

export type Staff = { id: string; full_name: string; role: "admin" | "membro"; email: string };

/** Validates the session with Supabase Auth and requires an ACTIVE team profile. */
export const getStaff = cache(async (): Promise<Staff | null> => {
  if (!isConfigured()) return null;
  const { data } = await (await supabaseServer()).auth.getUser();
  if (!data.user) return null;
  const [p] = await asStaff(data.user.id, (tx) =>
    tx`select id, full_name, role from profiles where id = ${data.user!.id} and active`);
  return p ? ({ ...p, email: data.user.email ?? "" } as Staff) : null;
});

export async function requireStaff(): Promise<Staff> {
  return (await getStaff()) ?? redirect("/admin/login");
}
export async function requireAdmin(): Promise<Staff> {
  const s = await requireStaff();
  return s.role === "admin" ? s : redirect("/admin");
}
