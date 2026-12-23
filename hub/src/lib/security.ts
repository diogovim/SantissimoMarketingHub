import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { headers } from "next/headers";
import { env } from "./env";
import { asService } from "./db";

export const newToken = () => randomBytes(32).toString("base64url"); // 256 bits
export const hashToken = (token: string) => createHash("sha256").update(token).digest();

export async function clientIp() {
  const h = await headers();
  return h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
}

/** Fixed-window limit stored in Postgres. Note: staff of the resort may share one public IP. */
export async function allow(action: string, limit: number, windowSeconds: number, extra = "") {
  const key = createHash("sha256").update(`${env("RATE_LIMIT_SALT")}|${action}|${await clientIp()}|${extra}`).digest("hex");
  const [row] = await asService((tx) => tx`select hit_rate_limit(${key}, ${limit}, ${windowSeconds}) as ok`);
  return row.ok as boolean;
}

export async function verifyTurnstile(token: unknown): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) return true; // not configured (documented). Honeypot + rate limit still apply.
  if (typeof token !== "string" || !token) return false;
  const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST", body: new URLSearchParams({ secret, response: token, remoteip: await clientIp() }),
  });
  return res.ok && (await res.json()).success === true;
}
