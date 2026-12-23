"use client";
import { Paperclip, X } from "lucide-react";
import { ACCEPT, MAX_FILES, checkFileMeta } from "@/lib/files";

export function FilePicker({ files, onChange, error, id = "files", label = "Arquivos de referência (opcional)" }: { files: File[]; onChange: (f: File[]) => void; error?: string; id?: string; label?: string }) {
  return (
    <div>
      <label htmlFor={id} className="label">{label}</label>
      <input id={id} type="file" multiple accept={ACCEPT} className="field file:mr-3 file:rounded-md file:border-0 file:bg-brand-brown/10 file:px-3 file:py-1 file:text-brand-brown"
        onChange={(e) => { onChange([...files, ...Array.from(e.target.files ?? [])]); e.target.value = ""; }} />
      <p className="hint">Até {MAX_FILES} arquivos de 10 MB: PDF, JPG, PNG, WEBP, DOCX, XLSX ou PPTX. Vídeos: cole o link na descrição.</p>
      <ul className="mt-2 space-y-1">
        {files.map((f, i) => {
          const problem = checkFileMeta(f) ?? (i >= MAX_FILES ? "Acima do limite de arquivos." : null);
          return (
            <li key={i} className="flex items-center gap-2 text-sm">
              <Paperclip size={14} aria-hidden /><span className="min-w-0 break-all">{f.name}</span>
              {problem && <span className="error">{problem.replace(f.name + ": ", "")}</span>}
              <button type="button" className="btn btn-ghost btn-sm ml-auto" aria-label={`Remover ${f.name}`} onClick={() => onChange(files.filter((_, j) => j !== i))}><X size={14} /></button>
            </li>
          );
        })}
      </ul>
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  );
}
