"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronRight, Gift, StickyNote, Ticket } from "lucide-react";
import type { ItemInscricao } from "@/lib/inscricoes";
import type { PresencaReuniao } from "@/lib/guarnicao";
import { dataCurta, formatarIdRitual } from "@/lib/format";
import { urlImagem } from "@/lib/links";
import { Aviso } from "@/components/ui";
import { ModalInscricao } from "@/app/admin/eventos/ModalInscricao";
import type { PessoaParticipante } from "@/app/admin/eventos/Participantes";
import type { ChavePix } from "@/lib/types";
import type { HistoricoContribuicao } from "@/lib/historico-inscricoes";
import { IconeStatusContribuicao } from "@/components/IconeStatusContribuicao";

const SITUACAO: Record<ItemInscricao["situacao"], { rotulo: string; cor: string }> = {
  confirmada: { rotulo: "Participante", cor: "bg-mata-100 text-mata-800" },
  espera: { rotulo: "Lista de espera", cor: "bg-amber-50 text-amber-700" },
  cancelada: { rotulo: "Cancelado", cor: "bg-stone-100 text-stone-500" },
};

const PAGAMENTO: Record<ItemInscricao["pagamento"], { rotulo: string; cor: string }> = {
  pendente: { rotulo: "Em aberto", cor: "bg-stone-100 text-stone-600" },
  informado: { rotulo: "Informado", cor: "bg-amber-50 text-amber-700" },
  pago: { rotulo: "Contribuído", cor: "bg-emerald-50 text-emerald-700" },
  isento: { rotulo: "Isento", cor: "bg-violet-100 text-violet-800" },
  na_hora: { rotulo: "Na hora", cor: "bg-ouro-100 text-ouro-700" },
  credito: { rotulo: "Crédito", cor: "bg-violet-50 text-violet-700" },
  aniversario: { rotulo: "Bônus de aniversário", cor: "bg-fuchsia-50 text-fuchsia-800" },
};

const CONTRIBUICAO_REUNIAO: Record<PresencaReuniao["contribuicao"], { rotulo: string; cor: string } | null> = {
  credito: { rotulo: "Crédito usado", cor: "bg-violet-50 text-violet-700" },
  dispensada: { rotulo: "Dispensado", cor: "bg-violet-100 text-violet-800" },
  equipe: { rotulo: "Equipe · isento", cor: "bg-violet-100 text-violet-800" },
  pendente: { rotulo: "Sem crédito", cor: "bg-stone-100 text-stone-600" },
  nao_exige: null,
};

/** Inscrições da ficha do participante: card com a miniatura do evento; ao tocar, abre o modal da participação. */
export function InscricoesDoParticipante({
  itens, reunioes = [], pessoa, anotacoesPorInscricao, historicoContribuicoes, valorContribuicao, podeIsentar = false, saldoCredito = null, chavePix = null,
}: {
  /** Chave Pix padrão, para o QR Code ao confirmar um Pix. */ chavePix?: ChavePix | null;
  itens: ItemInscricao[]; /** Presenças em reuniões (cards que levam à página da reunião). */ reunioes?: PresencaReuniao[]; pessoa: PessoaParticipante; anotacoesPorInscricao: Record<string, string | null>; historicoContribuicoes: Record<string, HistoricoContribuicao[]>; valorContribuicao: number | null;
  /** Admin: pode isentar a contribuição. */ podeIsentar?: boolean;
  /** Saldo de créditos da pessoa: habilita a forma "Pacote" ao confirmar. */ saldoCredito?: { disponiveis: number; debitos: number; saldo: number } | null;
}) {
  // Guarda só o id: depois de cada ação o modal mostra os dados atualizados da página
  const [aberta, setAberta] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok?: string; erro?: string }>();
  // Mostra as 5 participações mais recentes; "Carregar mais" revela de 5 em 5
  const [limite, setLimite] = useState(5);
  const atual = itens.find((i) => i.inscricaoId === aberta);
  const total = itens.length + reunioes.length;

  if (!itens.length && !reunioes.length) return <p className="px-5 py-10 text-center text-sm text-stone-400 sm:px-6">Nenhuma inscrição ainda.</p>;

  return (
    <>
      {msg && <div className="px-5 pt-4 sm:px-6"><Aviso tipo={msg.erro ? "erro" : "ok"}>{msg.erro ?? msg.ok}</Aviso></div>}
      <ul className="grid gap-2.5 p-4 sm:p-5">
        {[
          ...itens.map((i) => ({ tipo: "inscricao" as const, ordem: i.data + i.hora, i })),
          ...reunioes.map((r) => ({ tipo: "reuniao" as const, ordem: r.data + r.hora, r })),
        ].sort((a, b) => b.ordem.localeCompare(a.ordem)).slice(0, limite).map((x) => x.tipo === "reuniao" ? (
          <li key={`reuniao-${x.r.candidaturaId}`}>
            <Link
              href={`/admin/eventos/${x.r.eventoId}`}
              className="group flex w-full items-center gap-3.5 rounded-2xl border border-stone-200/80 bg-white p-2.5 pr-3 text-left transition hover:border-mata-200 hover:bg-mata-50/40 hover:shadow-sm"
            >
              <span className="h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-mata-900 ring-1 ring-stone-200">
                {x.r.capa && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={urlImagem(x.r.capa, 160)} width={64} height={64} loading="lazy" decoding="async" alt="" className="h-full w-full object-cover" />
                )}
              </span>
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 text-sm font-semibold text-stone-900">{x.r.ritualNumero ? `${formatarIdRitual(x.r.ritualNumero, null, null)} — ` : ""}{x.r.titulo}</span>
                <span className="mt-0.5 block text-xs text-stone-500">{dataCurta(x.r.data)} às {x.r.hora}{x.r.passado ? " · realizada" : ""}</span>
                <span className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  {x.r.reuniao && <span className="chip tag-reuniao-ficha bg-sky-50 text-sky-800">Reunião</span>}
                  <span className={`chip ${x.r.papel ? "tag-equipe-ficha bg-sky-50 text-sky-800" : x.r.situacao === "espera" ? "bg-amber-50 text-amber-700" : "bg-mata-100 text-mata-800"}`}>{x.r.papel === "mestre" ? "Mestre" : x.r.papel === "guardiao" ? "Guardião" : x.r.situacao === "espera" ? "Lista de espera" : "Presença"}</span>
                  {CONTRIBUICAO_REUNIAO[x.r.contribuicao] && <span className={`chip gap-1 ${CONTRIBUICAO_REUNIAO[x.r.contribuicao]!.cor}`}>{x.r.contribuicao === "credito" && <Ticket size={11} strokeWidth={2.3} className="shrink-0" aria-hidden />}{CONTRIBUICAO_REUNIAO[x.r.contribuicao]!.rotulo}</span>}
                </span>
              </span>
              <ChevronRight size={18} className="shrink-0 text-stone-300 transition group-hover:translate-x-0.5 group-hover:text-mata-600" />
            </Link>
          </li>
        ) : ((i) => (
          <li key={i.inscricaoId}>
            <button
              type="button"
              onClick={() => { setMsg(undefined); setAberta(i.inscricaoId); }}
              className="group block w-full rounded-2xl border border-stone-200/80 bg-white p-2.5 pr-3 text-left transition hover:border-mata-200 hover:bg-mata-50/40 hover:shadow-sm"
            >
              <span className="flex items-center gap-3.5">
              {/* Miniatura quadrada da capa, na versão reduzida */}
              <span className="h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-mata-900 ring-1 ring-stone-200">
                {i.capa && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={urlImagem(i.capa, 160)} width={64} height={64} loading="lazy" decoding="async" alt="" className="h-full w-full object-cover" />
                )}
              </span>
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 text-sm font-semibold text-stone-900">
                  {i.ritualNumero ? `${formatarIdRitual(i.ritualNumero, null, null)} — ` : ""}{i.titulo}
                </span>
                <span className="mt-0.5 block text-xs text-stone-500">
                  {dataCurta(i.data)} às {i.hora}{i.passado ? " · realizado" : ""}
                </span>
                <span className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  <span className={`chip ${i.papel && i.situacao === "confirmada" ? "tag-equipe-ficha bg-sky-50 text-sky-800" : SITUACAO[i.situacao].cor}`}>{i.papel && i.situacao === "confirmada" ? (i.papel === "mestre" ? "Mestre" : "Guardião") : SITUACAO[i.situacao].rotulo}</span>
                  {i.temContribuicao && <span className={`chip gap-1 ${i.pagamento === "isento" ? "tag-isento" : ""} ${i.pagamento === "aniversario" ? "tag-bonus-ficha" : ""} ${PAGAMENTO[i.pagamento].cor}`}><IconeStatusContribuicao situacao={i.pagamento} />{i.pagamento === "aniversario" && <Gift size={11} strokeWidth={2.3} className="shrink-0" aria-hidden />}{PAGAMENTO[i.pagamento].rotulo}</span>}
                </span>
              </span>
              <ChevronRight size={18} className="shrink-0 text-stone-300 transition group-hover:translate-x-0.5 group-hover:text-mata-600" />
              </span>
              {/* Anotação feita para esta pessoa nesta participação: abaixo da capa, na largura toda, só com divisor */}
              {anotacoesPorInscricao[i.inscricaoId]?.trim() && (
                <span className="mt-2.5 flex items-start gap-2 border-t border-stone-200/80 px-0.5 pt-2.5 text-xs leading-snug text-stone-600">
                  <StickyNote size={13} className="mt-px shrink-0 text-amber-600" aria-hidden />
                  <span className="line-clamp-3 whitespace-pre-line">{anotacoesPorInscricao[i.inscricaoId]}</span>
                </span>
              )}
            </button>
          </li>
        ))(x.i))}
      </ul>
      {total > limite && (
        <div className="px-4 pb-4 sm:px-5 sm:pb-5">
          <button type="button" onClick={() => setLimite((l) => l + 5)} className="btn-secundario h-10 w-full justify-center text-sm">
            Carregar mais <span className="tabular-nums text-stone-500">({Math.min(5, total - limite)} de {total - limite} restantes)</span>
          </button>
        </div>
      )}

      {atual && (
        <ModalInscricao
          p={{
            ...pessoa,
            pagamento: atual.pagamento, inscricaoId: atual.inscricaoId, comprovante: atual.comprovante,
            inscritoEm: atual.inscritoEm, valor: atual.valor, informadoEm: atual.informadoEm, pagoEm: atual.pagoEm,
            anotacao: anotacoesPorInscricao[atual.inscricaoId] ?? null,
            historicoContribuicao: historicoContribuicoes[atual.inscricaoId] ?? [],
            forma: atual.forma, saldoCredito: atual.temContribuicao ? saldoCredito : null,
            contato: null,
          }}
          situacaoInscricao={atual.situacao}
          dados={{ eventoId: atual.eventoId, temContribuicao: atual.temContribuicao, valorContribuicao, gerenciar: true, podeIsentar, chavePix }}
          evento={{
            titulo: atual.ritualNumero ? `Ritual ${formatarIdRitual(atual.ritualNumero, null, null)}: ${atual.titulo}` : atual.titulo,
            quando: `${dataCurta(atual.data)} às ${atual.hora}${atual.passado ? " · realizado" : ""}`,
            capa: atual.capa,
            href: `/admin/eventos/${atual.eventoId}`,
          }}
          podeCancelar={!atual.passado}
          fechar={() => setAberta(null)}
          aoCancelar={(r) => { setAberta(null); setMsg(r); }}
        />
      )}
    </>
  );
}
