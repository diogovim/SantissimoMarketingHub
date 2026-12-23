import type { Metadata } from "next";
import { PublicShell } from "@/components/brand/chrome";
import { Alert } from "@/components/ui";
import { RequestForm } from "@/components/portal/request-form";
import { asService } from "@/lib/db";
import { isConfigured } from "@/lib/env";

export const metadata: Metadata = { title: "Nova solicitação" };
export const dynamic = "force-dynamic";

export default async function Page() {
  if (!isConfigured())
    return <PublicShell><Alert tone="warn" title="Configuração pendente">O sistema ainda não está conectado ao banco de dados, por isso não é possível enviar solicitações.</Alert></PublicShell>;
  const { departments, categories } = await asService(async (tx) => ({
    departments: [...(await tx`select id, name from departments where active order by name`)] as unknown as { id: string; name: string }[],
    categories: [...(await tx`select id, name from request_categories where active order by sort`)] as unknown as { id: number; name: string }[],
  }));
  return (
    <PublicShell>
      {departments.length === 0
        ? <Alert tone="warn" title="Formulário indisponível">A equipe de Marketing ainda precisa cadastrar os setores do resort.</Alert>
        : <RequestForm departments={departments} categories={categories} turnstileSiteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY} />}
    </PublicShell>
  );
}
