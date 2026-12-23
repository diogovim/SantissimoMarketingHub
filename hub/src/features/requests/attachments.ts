import "server-only";
import { randomUUID } from "node:crypto";
import { asService, asStaff } from "@/lib/db";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { MAX_FILES_PER_REQUEST, TYPES, extensionOf, safeFileName, sniff } from "@/lib/files";

const BUCKET = "attachments";
export type Upload = { id: string; name: string; url: string; type: string };
export type FileMeta = { name: string; size: number };
/** staffId null = requester (the caller has already verified the tracking token). */
type Actor = string | null;
const run = <T>(actor: Actor, fn: Parameters<typeof asService<T>>[0]) => (actor ? asStaff(actor, fn) : asService(fn));

export async function prepareUploads(requestId: string, files: FileMeta[], actor: Actor): Promise<Upload[]> {
  if (!files.length) return [];
  const storage = supabaseAdmin().storage.from(BUCKET);
  const [{ n }] = await asService((tx) => tx`select count(*)::int as n from request_attachments where request_id = ${requestId}`);
  if (n + files.length > MAX_FILES_PER_REQUEST)
    throw Object.assign(new Error("Limite de arquivos desta solicitação atingido."), { code: "P0001" });
  const uploads: Upload[] = [];
  for (const f of files) {
    const ext = extensionOf(f.name), id = randomUUID();
    const path = `${requestId}/${id}.${ext}`; // never built from the user's file name
    const { data, error } = await storage.createSignedUploadUrl(path);
    if (error) throw new Error("storage: " + error.message);
    await run(actor, (tx) => tx`insert into request_attachments
      (id, request_id, storage_path, file_name, mime_type, size_bytes, origin, uploaded_by)
      values (${id}, ${requestId}, ${path}, ${safeFileName(f.name)}, ${TYPES[ext]}, ${f.size},
              ${actor ? "equipe" : "solicitante"}, ${actor})`);
    uploads.push({ id, name: f.name, url: data.signedUrl, type: TYPES[ext] });
  }
  return uploads;
}

/** Downloads what was actually stored and checks it. Invalid files are removed. */
export async function confirmUploads(requestId: string, ids: string[], actor: Actor) {
  const storage = supabaseAdmin().storage.from(BUCKET);
  const rows = await asService((tx) => tx`select id, storage_path, file_name from request_attachments
    where request_id = ${requestId} and id = any(${ids}::uuid[]) and not ready
      and origin = ${actor ? "equipe" : "solicitante"}`);
  const rejected: string[] = [];
  for (const row of rows) {
    const { data } = await storage.download(row.storage_path);
    const bytes = data ? new Uint8Array(await data.arrayBuffer()) : null;
    const mime = bytes ? sniff(bytes, row.file_name) : null;
    if (bytes && mime) {
      await run(actor, (tx) => tx`update request_attachments set ready = true, size_bytes = ${bytes.length}, mime_type = ${mime} where id = ${row.id}`);
    } else {
      rejected.push(row.file_name);
      await storage.remove([row.storage_path]);
      await asService((tx) => tx`delete from request_attachments where id = ${row.id}`);
    }
  }
  return { rejected };
}

/** One-minute link that forces download, so nothing is rendered or executed in the browser. */
export async function downloadUrl(requestId: string, attachmentId: string): Promise<string | null> {
  const [a] = await asService((tx) => tx`select storage_path, file_name from request_attachments
    where id = ${attachmentId} and request_id = ${requestId} and ready`);
  if (!a) return null;
  const { data } = await supabaseAdmin().storage.from(BUCKET).createSignedUrl(a.storage_path, 60, { download: a.file_name });
  return data?.signedUrl ?? null;
}

/** Removes files of requests closed longer than the configured retention, and abandoned uploads. */
export async function cleanupAttachments(): Promise<number> {
  const rows = await asService((tx) => tx`
    select a.id, a.storage_path from request_attachments a join requests r on r.id = a.request_id, system_settings s
    where (not a.ready and a.created_at < now() - interval '1 day')
       or (s.retention_months is not null and r.closed_at < now() - make_interval(months => s.retention_months))
    limit 500`);
  if (!rows.length) return 0;
  const { error } = await supabaseAdmin().storage.from(BUCKET).remove(rows.map((r) => r.storage_path));
  if (error) throw new Error("storage: " + error.message);
  await asService((tx) => tx`delete from request_attachments where id = any(${rows.map((r) => r.id)}::uuid[])`);
  return rows.length;
}
