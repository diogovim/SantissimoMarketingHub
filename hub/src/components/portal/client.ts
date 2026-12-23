"use client";
import type { Upload } from "@/features/requests/attachments";

export class ApiError extends Error { constructor(message: string, public status: number, public fields?: Record<string, string>) { super(message); } }

export async function api<T>(url: string, body: unknown): Promise<T> {
  let res: Response;
  try { res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), cache: "no-store" }); }
  catch { throw new ApiError("Falha de conexão. Verifique sua internet e tente novamente.", 0); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.error ?? "Não foi possível concluir.", res.status, data.fields);
  return data as T;
}

/** Sends each file straight to private storage. Returns the ids that arrived and the names that failed. */
export async function sendFiles(uploads: Upload[], files: File[]) {
  const sent: string[] = [], failed: string[] = [];
  for (const [i, u] of uploads.entries()) {
    const form = new FormData();
    form.append("cacheControl", "3600");
    form.append("", new File([files[i]], u.name, { type: u.type }));
    try {
      const res = await fetch(u.url, { method: "PUT", body: form, headers: { "x-upsert": "false" } });
      if (res.ok) sent.push(u.id); else failed.push(u.name);
    } catch { failed.push(u.name); }
  }
  return { sent, failed };
}
