/* eslint-disable @next/next/no-img-element */
import type { Metadata } from "next";
import { requireStaff } from "@/lib/auth";
import { signOut } from "@/features/admin/actions";
import { AdminNav } from "@/components/admin/nav";
import { AutoRefresh } from "@/components/admin/auto-refresh";
import { Footer } from "@/components/brand/chrome";

export const metadata: Metadata = { title: "Painel" };

export default async function Layout({ children }: { children: React.ReactNode }) {
  const me = await requireStaff();
  return (<>
    <header className="border-b border-line bg-surface">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
        <div className="flex items-center gap-3">
          <img src="/brand/symbol.svg" alt="Santíssimo Resort" width={36} height={32} className="h-9 w-auto" />
          <span className="text-sm font-semibold text-brand-brown">Marketing Hub</span>
        </div>
        <div className="order-3 w-full min-w-0 md:order-none md:w-auto"><AdminNav admin={me.role === "admin"} /></div>
        <form action={signOut} className="ml-auto flex items-center gap-3">
          <span className="hidden text-xs text-muted sm:inline">{me.full_name} · {me.role === "admin" ? "Administrador" : "Membro"}</span>
          <button className="btn btn-secondary btn-sm">Sair</button>
        </form>
      </div>
    </header>
    <AutoRefresh />
    <main className="mx-auto w-full max-w-7xl px-4 py-6">{children}</main>
    <Footer />
  </>);
}
