import { ASPECTOS } from "@/lib/depoimentos-regras";
import type { resumoDepoimentos } from "@/lib/depoimentos";
import { Star } from "lucide-react";
import { Avatar } from "@/components/Avatar";
import { CabecalhoAba } from "@/app/admin/eventos/[id]/CabecalhoAba";

type Resumo = Awaited<ReturnType<typeof resumoDepoimentos>>;

export function DepoimentosRitual({ resumo, acoes }: { resumo: Resumo; acoes?: React.ReactNode }) {
  return <section className="px-3 pt-2.5 pb-4 sm:px-4 md:px-5 md:pt-4" aria-label="Avaliações dos participantes">
    <div className="flex items-center justify-between gap-2"><CabecalhoAba Icone={Star} titulo="Avaliações dos participantes" resumo={`${resumo.quantidade} ${resumo.quantidade === 1 ? "avaliação" : "avaliações"}`} fundo="linear-gradient(180deg, #2f9e6e 0%, #0f4a33 100%)" className="min-w-0 flex-1" />{acoes}</div>
    {resumo.quantidade > 0 && <dl className="mt-4 grid gap-2 sm:grid-cols-2">{ASPECTOS.map(([chave, titulo]) => <div key={chave} className="flex items-center justify-between gap-2 rounded-xl bg-stone-50 px-3 py-2 text-sm"><dt className="text-stone-600">{titulo}</dt><dd className="shrink-0 font-bold tabular-nums text-mata-800">{resumo.medias[chave]?.toFixed(1).replace(".", ",")}</dd></div>)}</dl>}
    {resumo.depoimentos.length ? <ul className="mt-4 space-y-2">{resumo.depoimentos.map((d) => <li key={d.$id} className="rounded-xl border border-stone-100 bg-stone-50/70 p-3"><div className="flex items-center justify-between gap-3"><div className="flex min-w-0 items-center gap-2.5"><Avatar nome={d.autor} foto={d.autorFoto} tamanho={36} leve /><strong className="truncate text-sm text-stone-800">{d.autor}</strong></div><time className="shrink-0 text-xs text-stone-500">{new Date(d.$createdAt).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}</time></div><p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-stone-700">{d.texto}</p></li>)}</ul> : <p className="mt-4 text-sm text-stone-500">Nenhum depoimento recebido ainda.</p>}
    {resumo.temMais && <p className="mt-3 text-xs text-stone-500">Exibindo os 100 depoimentos mais recentes.</p>}
  </section>;
}
