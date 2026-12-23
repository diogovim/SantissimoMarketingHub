"use client";
import { Fragment, useActionState, useEffect, useRef, useState } from "react";
import { Alert } from "@/components/ui";
import type { State } from "@/features/admin/actions";

export function ActionForm({ action, submit, children, variant = "primary", confirmText, className = "space-y-3", fieldsKey }: {
  action: (state: State, data: FormData) => Promise<State>; submit: string; children?: React.ReactNode;
  variant?: "primary" | "secondary" | "danger"; confirmText?: string; className?: string;
  /** Remounts only the fields when server data changes, keeping the success message. */
  fieldsKey?: string;
}) {
  const [state, run, pending] = useActionState(action, null);
  const [copied, setCopied] = useState(false);
  // React resets uncontrolled forms after an action; put typed values back when it failed.
  const form = useRef<HTMLFormElement>(null), values = useRef<FormData | null>(null);
  useEffect(() => {
    if (!state?.error || !form.current || !values.current) return;
    for (const el of Array.from(form.current.elements) as HTMLInputElement[]) {
      if (!el.name || el.type === "hidden" || el.type === "submit") continue;
      if (el.type === "checkbox") el.checked = values.current.has(el.name);
      else if (el.type !== "password") el.value = String(values.current.get(el.name) ?? "");
    }
  }, [state]);
  return (
    <form ref={form} className={className} action={run}
      onSubmit={(e) => {
        if (confirmText && !confirm(confirmText)) return e.preventDefault();
        values.current = new FormData(e.currentTarget); setCopied(false);
      }}>
      <Fragment key={fieldsKey}>{children}</Fragment>
      {state?.error && <Alert tone="error">{state.error}</Alert>}
      {state?.success && <Alert tone="success">{state.success}</Alert>}
      {state?.link && (
        <div className="flex flex-col gap-2">
          <input readOnly aria-label="Novo link de acompanhamento" className="field" value={state.link} onFocus={(e) => e.target.select()} />
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => navigator.clipboard.writeText(state.link!).then(() => setCopied(true))}>{copied ? "Copiado" : "Copiar link"}</button>
        </div>
      )}
      <button className={`btn btn-${variant} btn-sm`} disabled={pending}>{pending ? "Aguarde…" : submit}</button>
    </form>
  );
}
