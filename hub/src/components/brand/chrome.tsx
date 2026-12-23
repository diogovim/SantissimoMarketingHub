/* eslint-disable @next/next/no-img-element */
import Link from "next/link";

export function Footer() {
  return (
    <footer className="mt-auto border-t border-line">
      <div className="mx-auto flex max-w-6xl flex-col items-center gap-1 px-4 py-6 text-center text-xs text-muted sm:flex-row sm:justify-between">
        <p>Santíssimo Resort · Tiradentes</p>
        <p>Desenvolvido por Diogo Vilela.</p>
      </div>
      <div className="brand-bar" />
    </footer>
  );
}

export function PublicHeader() {
  return (
    <header className="border-b border-line bg-surface">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
        <Link href="/" className="flex items-center gap-3">
          <img src="/brand/symbol.svg" alt="Santíssimo Resort" width={40} height={36} className="h-10 w-auto" />
          <span className="text-sm font-semibold text-brand-brown">Central de Marketing</span>
        </Link>
        <Link href="/solicitar" className="btn btn-ghost btn-sm">Nova solicitação</Link>
      </div>
    </header>
  );
}

export function PublicShell({ children }: { children: React.ReactNode }) {
  return (<><PublicHeader /><main className="mx-auto w-full max-w-3xl px-4 py-8 sm:py-12">{children}</main><Footer /></>);
}
