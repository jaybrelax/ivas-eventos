import { BadgeCheck, Hourglass } from "lucide-react";
import type { SituacaoPagamento } from "@/lib/types";

/** Ícones compactos para os estados que precisam ser reconhecidos rapidamente nas tags. */
export function IconeStatusContribuicao({ situacao }: { situacao: SituacaoPagamento }) {
  if (situacao === "isento") return <BadgeCheck size={11} strokeWidth={2.3} className="shrink-0" aria-hidden />;
  if (situacao === "pendente") return <Hourglass size={11} strokeWidth={2.3} className="shrink-0" aria-hidden />;
  return null;
}
