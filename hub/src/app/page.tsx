/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { ArrowRight, ClipboardList, ListChecks, Search, Send } from "lucide-react";
import { Intro } from "@/components/brand/intro";
import { Footer } from "@/components/brand/chrome";
import { asService } from "@/lib/db";
import { isConfigured } from "@/lib/env";

export const dynamic = "force-dynamic";

async function guidelines(): Promise<string | null> {
  if (!isConfigured()) return null;
  try { return (await asService((tx) => tx`select service_guidelines from system_settings`))[0]?.service_guidelines ?? null; }
  catch { return null; }
}

const STEPS = [
  [Send, "Envie", "Preencha o formulário e guarde o seu link individual."],
  [ClipboardList, "Triagem", "O Marketing analisa o pedido e valida a prioridade."],
  [ListChecks, "Acompanhe", "Veja o status, responda dúvidas e aprove materiais."],
] as const;

export default async function Home() {
  const extra = await guidelines();
  return (
    <>
      <Intro />
      <main>
        <section className="relative overflow-hidden">
          <img src="/brand/symbol-mono.svg" alt="" aria-hidden className="pointer-events-none absolute -right-16 top-6 hidden w-96 opacity-[0.05] md:block" />
          <div className="mx-auto flex max-w-3xl flex-col items-center gap-5 px-4 pb-12 pt-10 text-center sm:pt-16">
            <img src="/brand/logo-full.svg" alt="Santíssimo Resort · Tiradentes" width={188} height={158} className="h-auto w-44" />
            <h1>Central de Solicitações de Marketing</h1>
            <p className="max-w-xl text-muted">O Marketing cuida das artes, materiais, fotos, vídeos, eventos e comunicação do resort. Envie seu pedido em um só lugar e acompanhe cada etapa.</p>
            <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
              <Link href="/solicitar" className="btn btn-primary">Solicitar uma demanda <ArrowRight size={16} aria-hidden /></Link>
              <Link href="/acompanhar" className="btn btn-secondary"><Search size={16} aria-hidden /> Acompanhar solicitação</Link>
            </div>
          </div>
        </section>
        <section className="mx-auto max-w-4xl px-4 pb-10" aria-labelledby="como">
          <h2 id="como" className="section-title mb-5">Como funciona</h2>
          <ol className="grid gap-4 md:grid-cols-3">
            {STEPS.map(([Icon, title, body], i) => (
              <li key={title} className="card">
                <Icon size={20} className="mb-3 text-brand-brown" aria-hidden />
                <h3>{i + 1}. {title}</h3><p className="text-sm text-muted">{body}</p>
              </li>
            ))}
          </ol>
        </section>
        <section className="mx-auto max-w-4xl px-4 pb-14" aria-labelledby="atendimento">
          <div className="card">
            <h2 id="atendimento" className="section-title mb-3">Sobre o atendimento</h2>
            <ul className="list-disc space-y-1 pl-5 text-sm">
              <li>Há uma fila única, ordenada pela prioridade validada pelo Marketing e pela data de chegada.</li>
              <li>A data que você pede é um desejo: o prazo só está confirmado quando o Marketing registrar a previsão.</li>
              <li>A posição na fila pode mudar e não é uma previsão de entrega.</li>
              <li>Não é preciso criar conta. Guarde o link de acompanhamento e não o repasse.</li>
            </ul>
            {extra && <p className="mt-4 whitespace-pre-line text-sm">{extra}</p>}
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
