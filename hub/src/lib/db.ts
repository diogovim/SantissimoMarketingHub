import "server-only";
import postgres from "postgres";
import { env } from "./env";

export type Tx = postgres.TransactionSql;
const globalForDb = globalThis as unknown as { sql?: postgres.Sql };

function client() {
  return (globalForDb.sql ??= postgres(env("DATABASE_URL"), {
    max: 5, idle_timeout: 20,
    // TLS for any non-local database, whatever the connection string says.
    ssl: /@(localhost|127\.0\.0\.1)[:/]/.test(env("DATABASE_URL")) ? false : "require", connect_timeout: 10,
    prepare: false, // required by Supabase's transaction pooler
    onnotice: () => {},
    types: { date: { to: 1082, from: [1082], serialize: (x: string) => x, parse: (x: string) => x } },
  }));
}

/** Runs as a signed-in team member: Postgres applies RLS and column grants for this user. */
export function asStaff<T>(userId: string, fn: (tx: Tx) => Promise<T>, context: Record<string, string> = {}): Promise<T> {
  return client().begin(async (tx) => {
    await tx`select set_config('request.jwt.claims', ${JSON.stringify({ sub: userId, role: "authenticated" })}, true)`;
    for (const [k, v] of Object.entries(context)) await tx`select set_config(${"app." + k}, ${v}, true)`;
    await tx`set local role authenticated`;
    return fn(tx);
  }) as Promise<T>;
}

/** Server-only operations for the public portal. Every caller must verify the token or be input-only. */
export function asService<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
  return client().begin(async (tx) => {
    await tx`set local role service_role`;
    return fn(tx);
  }) as Promise<T>;
}

/** Errors raised by our SQL functions carry messages that are safe to show. */
export function publicMessage(e: unknown): string | null {
  const err = e as { code?: string; message?: string };
  if (err?.code === "P0001" || err?.code === "P0002") return err.message ?? null;
  if (err?.code === "23505") return "Já existe um registro com esse nome.";
  if (err?.code === "42501") return "Você não tem permissão para esta ação.";
  return null;
}
