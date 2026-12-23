"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, ListTodo, Megaphone, Settings } from "lucide-react";

export function AdminNav({ admin }: { admin: boolean }) {
  const path = usePathname();
  const items = [["/admin", "Painel", LayoutDashboard], ["/admin/solicitacoes", "Solicitações", ListTodo], ["/admin/comunicados", "Comunicados", Megaphone],
    ...(admin ? [["/admin/configuracoes", "Configurações", Settings] as const] : [])] as const;
  return (
    <nav aria-label="Painel" className="flex gap-1 overflow-x-auto">
      {items.map(([href, label, Icon]) => {
        const active = href === "/admin" ? path === href : path.startsWith(href);
        return <Link key={href} href={href} aria-current={active ? "page" : undefined} className={`btn btn-sm shrink-0 ${active ? "btn-primary" : "btn-ghost"}`}><Icon size={15} aria-hidden />{label}</Link>;
      })}
    </nav>
  );
}
