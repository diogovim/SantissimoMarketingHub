import type { Metadata } from "next";
import { PublicShell } from "@/components/brand/chrome";
import { Tracking } from "@/components/portal/tracking";
export const metadata: Metadata = { title: "Acompanhamento" };
export default async function Page({ params }: { params: Promise<{ protocolo: string }> }) {
  return <PublicShell><Tracking protocol={(await params).protocolo} /></PublicShell>;
}
