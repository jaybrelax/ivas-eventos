"use client";

import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";

/** Botão circular minimalista de voltar à página anterior. Sem histórico (página aberta direto), vai para `fallback`. */
export function BotaoVoltar({ fallback, rotulo = "Voltar", className = "" }: { fallback: string; rotulo?: string; className?: string }) {
  const router = useRouter();
  return (
    <button
      type="button"
      onClick={() => (window.history.length > 1 ? router.back() : router.push(fallback))}
      aria-label={rotulo}
      title={rotulo}
      className={`botao-voltar-circulo grid h-8 w-8 shrink-0 place-items-center rounded-full border border-stone-200 bg-white text-stone-600 transition hover:bg-stone-100 hover:text-stone-900 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mata-600 ${className}`}
    >
      <ArrowLeft size={15} aria-hidden />
    </button>
  );
}
