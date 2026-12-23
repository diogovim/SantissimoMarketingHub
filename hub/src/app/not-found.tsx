import Link from "next/link";
import { PublicShell } from "@/components/brand/chrome";
import { Empty } from "@/components/ui";
export default function NotFound() {
  return <PublicShell><Empty title="Página não encontrada"><Link className="link" href="/">Voltar ao início</Link></Empty></PublicShell>;
}
