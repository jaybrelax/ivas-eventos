"use client";

import { useEffect, useState } from "react";
import { SlidersHorizontal, Ticket, X } from "lucide-react";
import Link from "next/link";
import { pacoteInativo, ROTULO_PACOTE, ROTULO_PACOTE_INATIVO } from "@/lib/creditos-rotulos";
import { IndicadorCreditos } from "@/components/IndicadorCreditos";

export type CreditoVisual = {
  id: string;
  rotulo: string;
  situacao: "bloqueado" | "disponivel" | "utilizado" | "cancelado";
  /** Foi cedido a outra pessoa (o titular não é quem comprou). */
  cedidoParaOutro: boolean;
  titularNome: string | null;
  /** Pacote ou ritual onde foi usado, para o aviso ao passar o mouse. */
  detalhe: string;
};
export type PessoaVisual = { id: string; nome: string; foto?: string | null };
export type PacoteVisual = {
  id: string;
  nome: string;
  quantidade: number;
  valor: number | null;
  situacao: "pendente" | "informado" | "pago" | "cancelado";
  origem: "participante" | "equipe";
  criadoEm: string;
  /** Descrição do pacote no catálogo (ou a observação do lançamento). */
  descricao: string | null;
  disponiveis: number;
  bloqueados: number;
  utilizados: number;
  cedidos: number;
};

/** Cor de cada crédito, igual às bolinhas da ficha: verde disponível, neutro usado, âmbar aguardando, mostarda cedido. */
const ESTILO: Record<CreditoVisual["situacao"], string> = {
  disponivel: "disponivel",
  utilizado: "utilizado",
  bloqueado: "bloqueado",
  cancelado: "cancelado",
};
const ROTULO: Record<CreditoVisual["situacao"], string> = {
  disponivel: "Disponível",
  utilizado: "Utilizado",
  bloqueado: "Aguardando pagamento",
  cancelado: "Cancelado",
};

/** Disponíveis primeiro, depois aguardando pagamento, cedidos e usados. */
const ORDEM = ["disponivel", "bloqueado", "cedido", "utilizado", "cancelado"];
const estiloDe = (c: CreditoVisual) => (c.cedidoParaOutro ? "cedido" : ESTILO[c.situacao]);
const formatoReal = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const data = (iso: string) => new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date(iso));

/**
 * Créditos da pessoa como ícones, com os pacotes acima. Só consulta: a cessão de crédito é feita pela própria pessoa,
 * no app dela (Minha conta). A equipe não cede nem devolve créditos.
 */
export function GerenciarCreditos({
  nome, creditos, pacotes, children,
}: { pessoaId: string; nome: string; creditos: CreditoVisual[]; pessoas?: PessoaVisual[]; pacotes: PacoteVisual[]; children: React.ReactNode }) {
  const [aberto, setAberto] = useState(false);

  useEffect(() => {
    if (!aberto) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setAberto(false);
    document.addEventListener("keydown", esc);
    const rolagem = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", esc); document.body.style.overflow = rolagem; };
  }, [aberto]);

  const fechar = () => setAberto(false);

  const disponiveis = creditos.filter((c) => c.situacao === "disponivel");

  return (
    <>
      {/* O cartão inteiro abre a gaveta; o ícone no canto avisa que dá para gerenciar */}
      <div
        role="button"
        tabIndex={0}
        aria-label={`Gerenciar créditos de ${nome}`}
        onClick={() => setAberto(true)}
        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setAberto(true); } }}
        className="credito-resumo-card group relative cursor-pointer rounded-xl border border-stone-200 bg-stone-50/60 p-3 pr-12 transition hover:border-mata-300 hover:bg-stone-900/5 active:bg-stone-900/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mata-500"
      >
        {children}
        <span className="absolute top-3 right-3 grid h-8 w-8 place-items-center rounded-lg bg-stone-900/5 text-stone-600 transition group-hover:bg-mata-600 group-hover:text-white" aria-hidden>
          <SlidersHorizontal size={16} />
        </span>
      </div>

      {aberto && (
        <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label={`Créditos de ${nome}`}>
          <div className="gaveta-fundo fixed inset-0 bg-stone-950/60" onClick={fechar} />
          <div className="gaveta-direita absolute inset-y-0 right-0 z-10 flex w-full max-w-md flex-col gap-4 overflow-y-auto bg-white p-5 shadow-2xl sm:rounded-l-2xl">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-stone-900">Créditos de {nome}</h3>
                <p className="text-xs text-stone-500 tabular-nums">{disponiveis.length} disponíveis de {creditos.length}</p>
              </div>
              <button type="button" onClick={fechar} className="grid h-8 w-8 place-items-center rounded-full text-stone-500 hover:bg-stone-100" aria-label="Fechar">
                <X size={16} />
              </button>
            </div>

            <div className="credito-resumo-card rounded-xl border border-stone-200 bg-stone-50/60 p-3" role="group" aria-label="Créditos">
            <div className="flex flex-wrap gap-2.5">
              {[...creditos].sort((a, b) => ORDEM.indexOf(estiloDe(a)) - ORDEM.indexOf(estiloDe(b))).map((c) => (
                <span
                  key={c.id}
                  title={`Crédito ${c.rotulo} · ${c.detalhe} · ${c.cedidoParaOutro ? `cedido para ${c.titularNome ?? "outra pessoa"}` : ROTULO[c.situacao]}`}
                  className={`credito-bolinha ${estiloDe(c)} grid h-12 w-12 place-items-center rounded-full`}
                >
                  <Ticket size={20} aria-hidden />
                </span>
              ))}
            </div>
            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-xs text-stone-600" aria-label="Legenda dos créditos">
              {[["disponivel", "Disponível"], ...(creditos.some((c) => c.situacao === "bloqueado") ? [["bloqueado", "Aguardando pagamento"]] : []), ["cedido", "Cedido"], ["utilizado", "Usado"]].map(([estado, rotulo]) => <span key={estado} className="inline-flex items-center gap-1.5"><span className={`credito-bolinha ${estado} h-2.5 w-2.5 rounded-full`} aria-hidden />{rotulo}</span>)}
            </div>
            </div>

            {pacotes.length > 0 && (
              <div className="space-y-2">
                {pacotes.map((p) => (
                  <Link key={p.id} href={`/admin/creditos?pacote=${encodeURIComponent(p.id)}`} className="block rounded-xl border border-stone-200 bg-stone-50/60 p-3 transition hover:border-violet-300 hover:bg-violet-50/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-500" aria-label={`Configurar pacote ${p.nome}`}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-stone-900">
                        {p.nome} <span className="font-normal text-stone-500">· {p.quantidade} {p.quantidade === 1 ? "crédito" : "créditos"}</span>
                      </p>
                      <span className={`chip ${(pacoteInativo(p) ? ROTULO_PACOTE_INATIVO : ROTULO_PACOTE[p.situacao]).cor}`}>{(pacoteInativo(p) ? ROTULO_PACOTE_INATIVO : ROTULO_PACOTE[p.situacao]).rotulo}</span>
                    </div>
                    {p.descricao && <p className="mt-1 text-xs text-stone-600">{p.descricao}</p>}
                    <p className="mt-1.5 text-xs text-stone-500 tabular-nums">
                      {p.valor != null ? formatoReal(p.valor) : "Sem valor (cortesia)"} · {p.origem === "equipe" ? "lançado pela equipe" : "comprado pelo app"} · {data(p.criadoEm)}
                    </p>
                    <div className="mt-2"><IndicadorCreditos p={p} /></div>
                  </Link>
                ))}
              </div>
            )}

          </div>
        </div>
      )}
    </>
  );
}
