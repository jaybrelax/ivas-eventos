"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CalendarCheck, CheckCircle2 } from "lucide-react";
import { confirmarPresencaReuniaoAction } from "@/app/eventos/inscricao-actions";

export function BotaoPresencaReuniao({ eventoId, confirmada, encerrada, variante = "sidebar" }: {
  eventoId: string;
  confirmada: boolean;
  encerrada: boolean;
  variante?: "hero" | "sidebar" | "sticky";
}) {
  const [pendente, iniciar] = useTransition();
  const [erro, setErro] = useState<string | null>(null);
  const [concluida, setConcluida] = useState(false);
  const router = useRouter();
  const classes = `inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-5 text-sm font-semibold transition ${variante === "sticky" ? "whitespace-nowrap" : "w-full"}`;

  if (confirmada || concluida) return <span className={`${classes} bg-violet-600 text-white`}><CheckCircle2 size={19} /> Presença confirmada</span>;
  if (encerrada) return <span className={`${classes} bg-white/10 text-white/70`}>Prazo de confirmação encerrado</span>;

  return <div className={variante === "sticky" ? "" : "w-full"}>
    <button type="button" disabled={pendente} onClick={() => iniciar(async () => {
      setErro(null);
      try {
        const resultado = await confirmarPresencaReuniaoAction(eventoId);
        if (resultado.erro) setErro(resultado.erro);
        else { setConcluida(true); router.push("/minha-conta?aba=proximos"); }
      } catch {
        setErro("Não foi possível confirmar agora. Tente novamente.");
      }
    })} className={`${classes} cursor-pointer bg-emerald-600 text-white hover:bg-emerald-700 disabled:cursor-wait disabled:opacity-60`}>
      <CalendarCheck size={19} /> {pendente ? "Confirmando…" : "Confirmar presença"}
    </button>
    {erro && <p role="alert" className="mt-2 text-xs text-rose-300">{erro}</p>}
  </div>;
}
