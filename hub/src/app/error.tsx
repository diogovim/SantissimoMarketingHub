"use client";
import { Alert } from "@/components/ui";
export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="mx-auto max-w-lg px-4 py-16">
      <Alert tone="error" title="Não foi possível carregar">Verifique sua conexão e tente novamente.</Alert>
      <button className="btn btn-primary mt-4" onClick={reset}>Tentar novamente</button>
    </main>
  );
}
