/* eslint-disable @next/next/no-img-element */
import { AlertTriangle, CheckCircle2, CircleDot, Clock, Eye, HelpCircle, Inbox, Info, Loader2, PackageCheck, PlayCircle, Search, XCircle } from "lucide-react";
import { PRIORITY_LABEL, STATUS_LABEL, type Priority, type Status } from "@/lib/domain";

const STATUS_STYLE: Record<Status, [string, typeof Clock]> = {
  recebida: ["border-brand-turquoise bg-brand-turquoise/15", Inbox],
  em_triagem: ["border-brand-turquoise bg-brand-turquoise/15", Search],
  aguardando_informacoes: ["border-brand-orange bg-brand-orange/15", HelpCircle],
  aguardando_atendimento: ["border-brand-orange bg-brand-orange/15", Clock],
  em_producao: ["border-brand-brown/40 bg-brand-brown/8", PlayCircle],
  aguardando_aprovacao: ["border-brand-orange bg-brand-orange/15", Eye],
  pronta_retirada: ["border-brand-green bg-brand-green/15", PackageCheck],
  finalizada: ["border-brand-green bg-brand-green/15", CheckCircle2],
  cancelada: ["border-line bg-canvas", XCircle],
};
export function StatusBadge({ status }: { status: Status }) {
  const [style, Icon] = STATUS_STYLE[status];
  return <span className={`badge ${style}`}><Icon size={13} aria-hidden />{STATUS_LABEL[status]}</span>;
}
export function PriorityBadge({ priority }: { priority: Priority | null }) {
  if (!priority) return <span className="badge border-dashed border-line">A validar</span>;
  const style = { baixa: "border-line", normal: "border-brand-turquoise", alta: "border-brand-orange bg-brand-orange/15",
    urgente: "border-brand-coral bg-brand-coral/15" }[priority];
  return <span className={`badge ${style}`}>{priority === "urgente" ? <AlertTriangle size={13} aria-hidden /> : <CircleDot size={13} aria-hidden />}{PRIORITY_LABEL[priority]}</span>;
}

export function Alert({ tone = "info", title, children }: { tone?: "info" | "warn" | "error" | "success"; title?: string; children?: React.ReactNode }) {
  const [style, Icon] = ({
    info: ["border-brand-turquoise bg-brand-turquoise/12", Info], warn: ["border-brand-orange bg-brand-orange/12", AlertTriangle],
    error: ["border-danger/40 bg-danger/8", XCircle], success: ["border-brand-green bg-brand-green/15", CheckCircle2],
  } as const)[tone];
  return (
    <div role={tone === "error" ? "alert" : "status"} className={`flex gap-3 rounded-card border p-4 text-sm ${style}`}>
      <Icon size={18} className="mt-0.5 shrink-0" aria-hidden />
      <div className="min-w-0">{title && <p className="font-semibold">{title}</p>}{children}</div>
    </div>
  );
}
export function Empty({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
      <img src="/brand/symbol-mono.svg" alt="" width={72} height={68} className="opacity-15" />
      <p className="font-medium">{title}</p>
      {children && <div className="text-sm text-muted">{children}</div>}
    </div>
  );
}
export const Spinner = ({ label = "Carregando…" }: { label?: string }) => (
  <p role="status" className="flex items-center justify-center gap-2 py-10 text-sm text-muted"><Loader2 size={18} className="animate-spin" aria-hidden />{label}</p>
);
