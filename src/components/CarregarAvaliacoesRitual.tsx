"use client";

import { useCallback, useEffect, useState } from "react";
import { DepoimentosRitual } from "@/components/DepoimentosRitual";
import type { resumoDepoimentos } from "@/lib/depoimentos";

type Resumo = Awaited<ReturnType<typeof resumoDepoimentos>>;

export function CarregarAvaliacoesRitual({ eventoId, acoes }: { eventoId: string; acoes?: React.ReactNode }) {
  const [resumo, setResumo] = useState<Resumo | null>(null);
  const [erro, setErro] = useState(false);

  const carregar = useCallback(async () => {
    setErro(false);
    try {
      const resposta = await fetch(`/api/admin/eventos/${encodeURIComponent(eventoId)}/avaliacoes`, { cache: "no-store" });
      if (!resposta.ok) throw new Error("Falha ao carregar avaliações");
      setResumo(await resposta.json() as Resumo);
    } catch {
      setErro(true);
    }
  }, [eventoId]);

  useEffect(() => { void carregar(); }, [carregar]);

  if (resumo) return <DepoimentosRitual resumo={resumo} acoes={acoes} />;
  if (erro) return <div className="p-5 text-center"><p role="alert" className="text-sm text-stone-600">Não foi possível carregar as avaliações.</p><button type="button" onClick={() => void carregar()} className="btn-secundario mt-3 min-h-10">Tentar novamente</button></div>;
  return <><div className="flex justify-end px-3 pt-3 sm:px-4 md:px-5">{acoes}</div><div className="esqueleto m-4 h-32 rounded-2xl" aria-label="Carregando avaliações" /></>;
}
