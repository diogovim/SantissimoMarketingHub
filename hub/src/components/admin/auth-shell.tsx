/* eslint-disable @next/next/no-img-element */
import { Footer } from "@/components/brand/chrome";
import { Alert } from "@/components/ui";
import { isConfigured } from "@/lib/env";

export function AuthShell({ title, children }: { title: string; children: React.ReactNode }) {
  return (<>
    <main className="mx-auto flex w-full max-w-sm flex-col items-center gap-6 px-4 py-12">
      <img src="/brand/logo-full.svg" alt="Santíssimo Resort" width={160} height={134} className="h-auto w-36" />
      <div className="card w-full space-y-4">
        <h1 className="!text-xl">{title}</h1>
        {isConfigured() ? children : <Alert tone="warn" title="Configuração pendente">O Supabase ainda não foi configurado. Veja docs/SUPABASE.md.</Alert>}
      </div>
    </main>
    <Footer />
  </>);
}
