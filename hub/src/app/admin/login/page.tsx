import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/admin/auth-shell";
import { ActionForm } from "@/components/admin/action-form";
import { Alert } from "@/components/ui";
import { signIn } from "@/features/admin/actions";
export const metadata: Metadata = { title: "Entrar" };

export default async function Login({ searchParams }: { searchParams: Promise<{ erro?: string }> }) {
  const { erro } = await searchParams;
  return (
    <AuthShell title="Equipe de Marketing">
      {erro === "link" && <Alert tone="error">O link expirou ou já foi usado. Solicite um novo.</Alert>}
      <ActionForm action={signIn} submit="Entrar">
        <label className="block text-sm">E-mail<input name="email" type="email" autoComplete="username" className="field" required /></label>
        <label className="block text-sm">Senha<input name="password" type="password" autoComplete="current-password" className="field" required /></label>
      </ActionForm>
      <Link href="/admin/recuperar-senha" className="link text-sm">Esqueci minha senha</Link>
    </AuthShell>
  );
}
