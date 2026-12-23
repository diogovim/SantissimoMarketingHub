"use client";
import { Download } from "lucide-react";
import { useState } from "react";
import { FilePicker } from "@/components/portal/file-picker";
import { sendFiles } from "@/components/portal/client";
import { Alert } from "@/components/ui";
import { staffConfirmUploads, staffDownload, staffPrepareUploads } from "@/features/admin/actions";

export function DownloadButton({ requestId, id, name }: { requestId: string; id: string; name: string }) {
  const [error, setError] = useState(false);
  return (<>
    <button className="btn btn-ghost btn-sm" onClick={async () => {
      const url = await staffDownload(requestId, id).catch(() => null);
      if (url) location.assign(url); else setError(true);
    }}><Download size={14} aria-hidden /><span className="break-all text-left">{name}</span></button>
    {error && <span className="error">Arquivo indisponível.</span>}
  </>);
}

export function StaffUpload({ requestId }: { requestId: string }) {
  const [files, setFiles] = useState<File[]>([]), [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  async function send() {
    setBusy(true); setResult(null);
    try {
      const prep = await staffPrepareUploads(requestId, files.map((f) => ({ name: f.name, size: f.size })));
      if (!prep.uploads) throw new Error(prep.error);
      const { sent, failed } = await sendFiles(prep.uploads, files);
      const rejected = sent.length ? (await staffConfirmUploads(requestId, sent)).rejected : [];
      if (failed.length || rejected.length) throw new Error(`Falha em: ${[...failed, ...rejected].join(", ")}.`);
      setFiles([]); setResult({ tone: "success", text: "Arquivos publicados no acompanhamento." });
    } catch (e) { setResult({ tone: "error", text: (e as Error).message || "Falha no envio." }); }
    finally { setBusy(false); }
  }
  return (
    <div className="space-y-2 border-t border-line pt-3">
      <p className="text-xs text-muted">Arquivos enviados aqui ficam <strong>visíveis ao solicitante</strong> (use para o material a aprovar).</p>
      <FilePicker label="Material para o solicitante" id="staff-files" files={files} onChange={setFiles} />
      {result && <Alert tone={result.tone}>{result.text}</Alert>}
      <button className="btn btn-secondary btn-sm" disabled={busy || !files.length} onClick={send}>{busy ? "Enviando…" : "Enviar arquivos"}</button>
    </div>
  );
}
