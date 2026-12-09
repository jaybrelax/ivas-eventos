import type { SituacaoPacote } from "@/lib/types";

/** O que a barra precisa de um pacote (disponíveis, usados e aguardando já não contam os créditos cedidos). */
export type ResumoBarra = { situacao: SituacaoPacote; quantidade: number; disponiveis: number; bloqueados: number; utilizados: number; cedidos: number };

/**
 * Créditos de um pacote: barra fina segmentada (usado azul, disponível verde, aguardando pagamento âmbar) e a
 * contagem em texto, sem depender só da cor.
 */
export function IndicadorCreditos({ p }: { p: ResumoBarra }) {
  if (p.situacao === "cancelado") return <span className="text-[#8a8d91]">—</span>;
  const total = Math.max(p.quantidade, p.disponiveis + p.utilizados + p.bloqueados) || 1;
  // Um segmento por crédito. O consumo anda da direita para a esquerda: disponíveis primeiro (à esquerda),
  // depois aguardando pagamento e vazios, e os usados se acumulam no fim da barra (à direita).
  const usados = Array.from({ length: p.utilizados }, () => ({ rotulo: "Usado", cor: "credito-usado bg-mata-600" }));
  const antes = [
    ...Array.from({ length: p.disponiveis }, () => ({ rotulo: "Disponível", cor: "bg-[#31a24c]" })),
    ...Array.from({ length: p.cedidos }, () => ({ rotulo: "Cedido", cor: "credito-cedido" })),
    ...Array.from({ length: p.bloqueados }, () => ({ rotulo: "Aguardando pagamento", cor: "bg-[#f7b928]" })),
  ];
  const vazios = Array.from({ length: Math.max(0, total - antes.length - usados.length) }, () => ({ rotulo: "Sem estado", cor: "bg-[#e4e6eb]" }));
  const segmentos = [...antes, ...vazios, ...usados].slice(0, total);
  const resumo = [
    p.disponiveis + " de " + total + (p.disponiveis === 1 ? " disponível" : " disponíveis"),
    p.utilizados + (p.utilizados === 1 ? " usado" : " usados"),
    p.bloqueados ? p.bloqueados + " aguardando" : "",
    p.cedidos ? p.cedidos + (p.cedidos === 1 ? " cedido" : " cedidos") : "",
  ].filter(Boolean);
  return (
    <div className="min-w-36" role="img" aria-label={resumo.join(", ")}>
      <div className={"flex h-2 w-full " + (total > 30 ? "gap-px" : "gap-0.5")}>
        {segmentos.map((g, i) => <span key={i} title={"Crédito " + (i + 1) + ": " + g.rotulo} className={(total < 5 ? "h-full w-1/5 shrink-0 " : "h-full min-w-0 flex-1 ") + "rounded-full " + g.cor} />)}
      </div>
      <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs font-medium text-stone-700 tabular-nums max-sm:text-sm">
        <span className="whitespace-nowrap"><span className="mr-1 inline-block h-2 w-2 rounded-full bg-[#31a24c]" aria-hidden /><strong className="text-sm font-bold text-stone-900">{p.disponiveis}</strong> de {total}</span>
        <span className="whitespace-nowrap"><span className="mr-1 inline-block h-2 w-2 rounded-full credito-usado bg-mata-600" aria-hidden /><strong className="text-sm font-bold text-stone-900">{p.utilizados}</strong> {p.utilizados === 1 ? "usado" : "usados"}</span>
        {p.bloqueados > 0 && <span className="whitespace-nowrap"><span className="mr-1 inline-block h-2 w-2 rounded-full bg-[#f7b928]" aria-hidden /><strong className="text-sm font-bold text-stone-900">{p.bloqueados}</strong> aguardando</span>}
        {p.cedidos > 0 && <span className="whitespace-nowrap"><span className="mr-1 inline-block h-2 w-2 rounded-full credito-cedido" aria-hidden /><strong className="text-sm font-bold text-stone-900">{p.cedidos}</strong> {p.cedidos === 1 ? "cedido" : "cedidos"}</span>}
      </p>
    </div>
  );
}
