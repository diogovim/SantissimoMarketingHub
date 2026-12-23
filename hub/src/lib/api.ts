import "server-only";
import { NextResponse } from "next/server";
import { isConfigured } from "./env";
import { publicMessage } from "./db";

export const fail = (status: number, message: string, fields?: Record<string, string>) =>
  NextResponse.json({ error: message, fields }, { status, headers: { "Cache-Control": "no-store" } });
export const ok = (data: unknown) => NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });

/** Wrapper for public POST endpoints: same-origin only, size-limited JSON, safe errors. */
export function publicPost(handler: (body: Record<string, unknown>) => Promise<Response>) {
  return async (req: Request) => {
    if (!isConfigured()) return fail(503, "O sistema ainda não foi configurado. Avise a equipe de Marketing.");
    const origin = req.headers.get("origin"), host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
    if (!origin || new URL(origin).host !== host) return fail(403, "Origem não permitida.");
    try {
      const raw = await req.text();
      if (raw.length > 32_000) return fail(413, "Envio grande demais.");
      let body: unknown;
      try { body = JSON.parse(raw); } catch { return fail(400, "Requisição inválida."); }
      if (!body || typeof body !== "object") return fail(400, "Requisição inválida.");
      return await handler(body as Record<string, unknown>);
    } catch (e) {
      const msg = publicMessage(e);
      if (msg) return fail(409, msg);
      console.error("public api error", (e as Error).message);
      return fail(500, "Não foi possível concluir agora. Tente novamente em instantes.");
    }
  };
}
