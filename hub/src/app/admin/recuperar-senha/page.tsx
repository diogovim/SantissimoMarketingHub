import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/admin/auth-shell";
import { ActionForm } from "@/components/admin/action-form";
import { requestPasswordReset } from "@/features/admin/actions";
export const metadata: Metadata = { title: "Recuperar senha" };

export default function Recover() {
  return (
    <AuthShell title="Recuperar senha">
      <ActionForm action={requestPasswordReset} submit="Enviar link">
        <label className="block text-sm">E-mail<input name="email" type="email" autoComplete="username" className="field" required /></label>
      </ActionForm>
      <Link href="/admin/login" className="link text-sm">Voltar ao login</Link>
    </AuthShell>
  );
}
