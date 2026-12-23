"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

export function PasteLink() {
  const router = useRouter();
  const [error, setError] = useState("");
  function open(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const value = String(new FormData(e.currentTarget).get("link")).trim();
    const m = value.match(/\/acompanhar\/(MKT-\d{4}-\d{4,})#t=([A-Za-z0-9_-]{43})$/);
    if (!m) return setError("Cole o link completo que você recebeu ao enviar a solicitação.");
    router.push(`/acompanhar/${m[1]}#t=${m[2]}`);
  }
  return (
    <form onSubmit={open} className="card space-y-4">
      <h1>Acompanhar solicitação</h1>
      <div>
        <label htmlFor="link" className="label">Link de acompanhamento</label>
        <input id="link" name="link" className="field" autoComplete="off" aria-invalid={!!error} />
        {error && <p className="error" role="alert">{error}</p>}
      </div>
      <p className="text-sm text-muted">Perdeu o link? Peça um novo à equipe de Marketing, informando o número do protocolo.</p>
      <button className="btn btn-primary">Abrir</button>
    </form>
  );
}
