import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/admin/auth-shell";
import { ActionForm } from "@/components/admin/action-form";
import { setPassword } from "@/features/admin/actions";
import { requireStaff } from "@/lib/auth";
export const metadata: Metadata = { title: "Definir senha" };

export default async function SetPassword() {
  await requireStaff();
  return (
    <AuthShell title="Definir nova senha">
      <ActionForm action={setPassword} submit="Salvar senha">
        <label className="block text-sm">Nova senha (mínimo 10 caracteres)<input name="password" type="password" autoComplete="new-password" minLength={10} className="field" required /></label>
        <label className="block text-sm">Repita a senha<input name="confirm" type="password" autoComplete="new-password" minLength={10} className="field" required /></label>
      </ActionForm>
      <Link href="/admin" className="link text-sm">Ir para o painel</Link>
    </AuthShell>
  );
}
