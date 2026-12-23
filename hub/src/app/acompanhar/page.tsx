import type { Metadata } from "next";
import { PublicShell } from "@/components/brand/chrome";
import { PasteLink } from "@/components/portal/paste-link";
export const metadata: Metadata = { title: "Acompanhar solicitação" };
export default function Page() { return <PublicShell><PasteLink /></PublicShell>; }
