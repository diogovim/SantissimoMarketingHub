"use client";
import Link from "next/link";
import Script from "next/script";
import { useEffect, useRef, useState } from "react";
import { Copy, Loader2 } from "lucide-react";
import { Alert } from "@/components/ui";
import { FilePicker } from "./file-picker";
import { api, ApiError, sendFiles } from "./client";
import { CATEGORY_FIELDS, PRIORITIES, PRIORITY_LABEL, fmtDateTime, today } from "@/lib/domain";
import { MAX_FILES, checkFileMeta } from "@/lib/files";
import { fieldErrors, requestSchema } from "@/features/requests/schema";
import type { Upload } from "@/features/requests/attachments";

type Props = { departments: { id: string; name: string }[]; categories: { id: number; name: string }[]; turnstileSiteKey?: string };
type Done = { protocol: string; link: string; createdAt: string; warnings: string[] };
type Created = { protocol: string; token: string; createdAt: string; uploads: Upload[]; uploadError: boolean };

function Field({ name, label, error, hint, children }: { name: string; label: string; error?: string; hint?: string; children: React.ReactNode }) {
  return (
    <div>
      <label htmlFor={name} className="label">{label}</label>
      {children}
      {hint && <p className="hint">{hint}</p>}
      {error && <p className="error" id={`${name}-error`}>{error}</p>}
    </div>
  );
}

export function RequestForm({ departments, categories, turnstileSiteKey }: Props) {
  const [category, setCategory] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState("");
  const [done, setDone] = useState<Done | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const extra = CATEGORY_FIELDS[Number(category)] ?? [];

  useEffect(() => { formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(); }, [errors]);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const str = (k: string) => String(fd.get(k) ?? "");
    const data = {
      requester_name: str("requester_name"), requester_contact: str("requester_contact"), department_id: str("department_id"),
      category_id: str("category_id"), title: str("title"), description: str("description"), desired_date: str("desired_date"),
      deadline_reason: str("deadline_reason"), suggested_priority: str("suggested_priority"),
      details: Object.fromEntries(extra.map((f) => [f.key, str("d_" + f.key)])),
    };
    const check = requestSchema.safeParse(data); // the server validates again
    const badFile = files.map((f) => checkFileMeta(f)).find(Boolean) ?? (files.length > MAX_FILES ? `Envie no máximo ${MAX_FILES} arquivos.` : null);
    if (!check.success || badFile) {
      setErrors({ ...(check.success ? {} : fieldErrors(check.error)), ...(badFile ? { files: badFile } : {}) });
      setMessage("Revise os campos destacados."); return;
    }
    setErrors({}); setMessage(""); setBusy("Enviando solicitação…");
    try {
      const r = await api<Created>("/api/requests", { data, files: files.map((f) => ({ name: f.name, size: f.size })),
        website: str("website"), turnstile: str("cf-turnstile-response") });
      const warnings: string[] = [];
      if (r.uploadError) warnings.push("Os arquivos não puderam ser enviados. Anexe-os pela página de acompanhamento.");
      else if (r.uploads.length) {
        setBusy("Enviando arquivos…");
        const { sent, failed } = await sendFiles(r.uploads, files);
        if (sent.length) {
          try {
            const c = await api<{ rejected: string[] }>("/api/tracking/uploads/confirm", { protocol: r.protocol, token: r.token, ids: sent });
            if (c.rejected.length) warnings.push(`Recusados (conteúdo não corresponde ao formato): ${c.rejected.join(", ")}.`);
          } catch { failed.push("confirmação dos arquivos"); }
        }
        if (failed.length) warnings.push(`Falha no envio de: ${failed.join(", ")}. Anexe novamente pela página de acompanhamento.`);
      }
      setDone({ protocol: r.protocol, createdAt: r.createdAt, warnings, link: `${location.origin}/acompanhar/${r.protocol}#t=${r.token}` });
      window.scrollTo({ top: 0 });
    } catch (err) {
      const a = err as ApiError;
      setErrors(a.fields ?? {}); setMessage(a.message);
      (window as unknown as { turnstile?: { reset(): void } }).turnstile?.reset();
    } finally { setBusy(""); }
  }

  if (done) return <Confirmation done={done} />;
  const attrs = (name: string) => ({ id: name, name, className: "field", "aria-invalid": !!errors[name], "aria-describedby": errors[name] ? `${name}-error` : undefined });

  return (
    <form ref={formRef} onSubmit={submit} noValidate className="space-y-6">
      <div><h1>Nova solicitação</h1><p className="text-muted">Os campos são obrigatórios, exceto os marcados como opcionais.</p></div>
      <fieldset className="card space-y-4" disabled={!!busy}>
        <legend className="sr-only">Quem solicita</legend>
        <h2 className="section-title">Quem solicita</h2>
        <Field name="requester_name" label="Nome completo" error={errors.requester_name}><input {...attrs("requester_name")} autoComplete="name" maxLength={120} /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field name="department_id" label="Setor" error={errors.department_id}>
            <select {...attrs("department_id")} defaultValue=""><option value="" disabled>Selecione…</option>{departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select>
          </Field>
          <Field name="requester_contact" label="Contato" error={errors.requester_contact} hint="WhatsApp, ramal ou e-mail"><input {...attrs("requester_contact")} maxLength={160} /></Field>
        </div>
      </fieldset>
      <fieldset className="card space-y-4" disabled={!!busy}>
        <legend className="sr-only">A demanda</legend>
        <h2 className="section-title">A demanda</h2>
        <Field name="category_id" label="Categoria" error={errors.category_id}>
          <select {...attrs("category_id")} value={category} onChange={(e) => setCategory(e.target.value)}><option value="" disabled>Selecione…</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
        </Field>
        <Field name="title" label="Título da demanda" error={errors.title}><input {...attrs("title")} maxLength={120} /></Field>
        <Field name="description" label="Descrição detalhada" error={errors.description} hint="Objetivo, público, textos que devem aparecer e onde será usado."><textarea {...attrs("description")} rows={5} maxLength={4000} /></Field>
        {extra.length > 0 && (
          <div className="grid gap-4 rounded-field bg-canvas p-4 sm:grid-cols-2">
            {extra.map((f) => <Field key={f.key} name={"d_" + f.key} label={`${f.label} (opcional)`}><input id={"d_" + f.key} name={"d_" + f.key} type={f.type} maxLength={500} className="field" /></Field>)}
          </div>
        )}
        <FilePicker files={files} onChange={setFiles} error={errors.files} />
      </fieldset>
      <fieldset className="card space-y-4" disabled={!!busy}>
        <legend className="sr-only">Prazo e prioridade</legend>
        <h2 className="section-title">Prazo e prioridade</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field name="desired_date" label="Data desejada" error={errors.desired_date} hint="Entrega ou retirada. Não é um prazo confirmado."><input {...attrs("desired_date")} type="date" min={today()} /></Field>
          <Field name="suggested_priority" label="Prioridade sugerida" error={errors.suggested_priority} hint="O Marketing valida a prioridade.">
            <select {...attrs("suggested_priority")} defaultValue="normal">{PRIORITIES.map((p) => <option key={p} value={p}>{PRIORITY_LABEL[p]}</option>)}</select>
          </Field>
        </div>
        <Field name="deadline_reason" label="Justificativa do prazo" error={errors.deadline_reason}><textarea {...attrs("deadline_reason")} rows={2} maxLength={500} /></Field>
      </fieldset>
      {/* honeypot */}
      <div aria-hidden className="absolute -left-[9999px]"><label>Não preencha<input name="website" tabIndex={-1} autoComplete="off" /></label></div>
      {turnstileSiteKey && (<><Script src="https://challenges.cloudflare.com/turnstile/v0/api.js" strategy="afterInteractive" /><div className="cf-turnstile" data-sitekey={turnstileSiteKey} /></>)}
      <p className="text-xs text-muted">Seus dados são usados somente pela equipe de Marketing para atender esta solicitação.</p>
      {message && <Alert tone="error">{message}</Alert>}
      <button className="btn btn-primary w-full sm:w-auto" disabled={!!busy}>{busy ? <><Loader2 size={16} className="animate-spin" aria-hidden />{busy}</> : "Enviar solicitação"}</button>
    </form>
  );
}

function Confirmation({ done }: { done: Done }) {
  const [copied, setCopied] = useState<"" | "ok" | "fail">("");
  async function copy() {
    try { await navigator.clipboard.writeText(done.link); setCopied("ok"); }
    catch { setCopied("fail"); }
  }
  return (
    <div className="card space-y-4" data-testid="confirmation">
      <Alert tone="success" title="Solicitação recebida">Recebida em {fmtDateTime(done.createdAt)}. O recebimento não significa aprovação do prazo pedido.</Alert>
      <div><p className="text-sm text-muted">Protocolo</p><p className="text-2xl font-semibold text-brand-brown" data-testid="protocol">{done.protocol}</p></div>
      <div>
        <label htmlFor="link" className="label">Seu link individual de acompanhamento</label>
        <input id="link" readOnly value={done.link} className="field" onFocus={(e) => e.target.select()} />
        <p className="hint">Guarde agora: por segurança ele não é exibido de novo. Quem tiver o link vê esta solicitação.</p>
      </div>
      {done.warnings.map((w) => <Alert key={w} tone="warn">{w}</Alert>)}
      <div className="flex flex-col gap-3 sm:flex-row">
        <button className="btn btn-primary" onClick={copy}><Copy size={16} aria-hidden /> Copiar link</button>
        <a className="btn btn-secondary" href={done.link}>Abrir acompanhamento</a>
        <Link className="btn btn-ghost" href="/">Início</Link>
      </div>
      <p role="status" className="text-sm">{copied === "ok" ? "Link copiado." : copied === "fail" ? "Não foi possível copiar. Selecione o link e copie manualmente." : ""}</p>
    </div>
  );
}
