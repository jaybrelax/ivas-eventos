"use client";

import { ROTULO_ACAO } from "@/lib/creditos-rotulos";
import { useEffect, useState, useTransition, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowUpRight, Check, Download, FileImage, ImagePlus, Package, Plus, Send, SlidersHorizontal, Ticket, Trash2, Undo2, X } from "lucide-react";
import Link from "next/link";
import { Avatar } from "@/components/Avatar";
import { useImagem } from "@/components/useImagem";
import { ACEITA_COMPROVANTE } from "@/lib/imagem";
import { BuscaPessoa } from "@/components/BuscaPessoa";
import { BotaoConfirmar } from "@/components/Confirmar";
import { toast } from "@/components/Toaster";
import { Carregando } from "@/components/ui";
import { csvCampo } from "@/lib/csv";
import {
  confirmarPacoteAction, consumoDoPacoteAction, dispensarDebitoReuniaoAction, editarPacoteAction, excluirPacoteAction, lancarPacoteAction, quitarDebitoAction,
  type CreditoConsumo,
} from "./actions";

type Resultado = { ok?: string; erro?: string };

/** Roda uma ação do painel: avisa o resultado num toast e recarrega os dados da página. */
function useAcao() {
  const router = useRouter();
  const [pendente, iniciar] = useTransition();
  const rodar = (fn: () => Promise<Resultado>) =>
    iniciar(async () => {
      const r = await fn();
      if (r.erro) toast(r.erro, "erro");
      else if (r.ok) toast(r.ok, "ok");
      router.refresh();
    });
  return { pendente, rodar };
}

const dataHoraCurta = (iso: string) => new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
const dataDia = (iso: string) => iso.slice(0, 10).split("-").reverse().join("/");

/** Rodapé do modal do pacote: o que aconteceu com cada crédito (usado em qual ritual, devolvido, cedido). Carrega ao abrir. */
function HistoricoConsumo({ pacoteId }: { pacoteId: string }) {
  const [dados, setDados] = useState<{ creditos?: CreditoConsumo[]; erro?: string } | null>(null);
  useEffect(() => {
    let vivo = true;
    consumoDoPacoteAction(pacoteId).then((r) => vivo && setDados(r)).catch(() => vivo && setDados({ erro: "Não foi possível carregar o histórico." }));
    return () => { vivo = false; };
  }, [pacoteId]);
  const texto = (a: string, p: CreditoConsumo["passos"][number]) => {
    const ritual = p.evento ? `${p.evento.titulo} (${dataDia(p.evento.data)})` : null;
    if (a === "uso") return ritual ? `Usado em ${ritual}` : "Usado";
    if (a === "quitacao_debito") return ritual ? `Quitou a participação em ${ritual}` : "Quitou um débito";
    if (a === "devolucao") return ritual ? `Devolvido de ${ritual}` : "Devolvido";
    if (a === "cessao") return `Cedido${p.de && p.para ? `: ${p.de} → ${p.para}` : ""}`;
    if (a === "cessao_desfeita") return "Cessão desfeita";
    return p.observacao ? `Ajuste: ${p.observacao}` : "Ajuste";
  };
  return (
    <section className="historico-consumo space-y-2 border-t border-stone-200 pt-4" aria-label="Histórico de consumo dos créditos">
      <h4 className="flex items-center gap-1.5 text-sm font-semibold text-stone-900"><Ticket size={15} className="text-mata-600" aria-hidden /> Histórico de consumo</h4>
      {!dados ? (
        <p className="flex items-center gap-2 text-xs text-stone-500"><Carregando /> Carregando…</p>
      ) : dados.erro ? (
        <p className="text-xs text-red-700">{dados.erro}</p>
      ) : !dados.creditos?.length ? (
        <p className="text-xs text-stone-500">Este pacote ainda não tem créditos liberados.</p>
      ) : (
        <ol className="historico-consumo-lista divide-y divide-stone-100 rounded-xl border border-stone-200">
          {dados.creditos.map((c) => (
            <li key={c.id} className="flex gap-3 px-3 py-2.5">
              <span className={`credito-bolinha ${c.situacao === "utilizado" ? "utilizado" : c.situacao === "bloqueado" ? "bloqueado" : "disponivel"} mt-0.5 grid h-6 min-w-6 shrink-0 place-items-center rounded-full px-1.5 text-[11px] font-bold tabular-nums`}>{c.rotulo.split("/")[0]}</span>
              <div className="min-w-0 flex-1 text-xs">
                <p className="font-semibold text-stone-800">
                  Crédito {c.rotulo} <span className="font-normal text-stone-500">· {c.situacao === "utilizado" ? "usado" : c.situacao === "bloqueado" ? "aguardando pagamento" : "disponível"}</span>
                </p>
                {c.passos.length ? (
                  <ul className="mt-1 space-y-1">
                    {c.passos.map((p, i) => (
                      <li key={i} className="leading-snug text-stone-600">
                        <span className="break-words">{texto(p.acao, p)}</span>
                        <span className="block text-[11px] text-stone-400 tabular-nums">{dataHoraCurta(p.quando)}{p.por ? ` · por ${p.por}` : ""}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-0.5 text-stone-400">{c.situacao === "disponivel" ? "Ainda não usado." : "Sem movimentações."}</p>
                )}
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

/** Confirmar ou cancelar um pacote na lista da equipe. */
export type DadosPacote = { nome: string; valor: number | null; observacao: string | null; comprovante: string | null };

/** Dados do pacote que aparecem só no modal (a linha da lista fica enxuta). */
export type DetalhesPacote = { criadoEm: string; lancadoPor: string | null; pessoa: { id: string | null; nome: string; foto: string | null } };

/**
 * Linha (ou cartão) de um pacote: clicar em qualquer ponto abre o modal com os dados completos e a edição.
 * O conteúdo da linha vem pronto do servidor (children).
 */
export function PacoteClicavel({ as: Tag, className, children, pacoteId, situacao, quantidade, dados, detalhes, abrirAoCarregar = false }: {
  as: "tr" | "li"; className?: string; children: ReactNode; pacoteId: string; situacao: "pendente" | "informado" | "pago" | "cancelado"; quantidade: number; dados: DadosPacote; detalhes: DetalhesPacote; abrirAoCarregar?: boolean;
}) {
  const { pendente, rodar } = useAcao();
  const [editando, setEditando] = useState(false);
  const [qtd, setQtd] = useState(String(quantidade));
  const [sit, setSit] = useState<string>(situacao);
  const [remover, setRemover] = useState(false);
  const [vendo, setVendo] = useState(false);
  const { local, erro: erroFoto, otimizando, convertendoPdf, escolher } = useImagem("comprovante");
  const abrir = () => { setQtd(String(quantidade)); setSit(situacao); setRemover(false); setVendo(false); setEditando(true); };
  useEffect(() => {
    if (abrirAoCarregar && (Tag === "tr") === window.matchMedia("(min-width: 1024px)").matches) setEditando(true);
  }, [abrirAoCarregar, Tag]);
  useEffect(() => {
    if (!editando) return;
    const esc = (e: KeyboardEvent) => { if (e.key !== "Escape") return; if (vendo) setVendo(false); else setEditando(false); };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [editando, vendo]);
  const editor = editando && createPortal(
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label="Editar pacote">
      <div className="modal-pacote-backdrop gaveta-fundo fixed inset-0 bg-stone-950/60" onClick={() => setEditando(false)} />
      <form
        className="modal-pacote-editor gaveta-direita absolute inset-y-0 right-0 z-10 flex h-full w-full max-w-md flex-col overflow-hidden rounded-l-2xl border border-stone-200 bg-white text-left shadow-2xl max-sm:max-w-none max-sm:rounded-none max-sm:border-0"
        onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); rodar(async () => { const r = await editarPacoteAction(pacoteId, fd); if (r.ok) setEditando(false); return r; }); }}
      >
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain p-5 max-sm:pt-[max(1.25rem,env(safe-area-inset-top))]">
        <div className="flex items-start justify-between gap-3">
          <h3 className="flex min-w-0 items-center gap-2 pt-1 text-sm font-semibold text-stone-900"><Package size={17} className="shrink-0 text-mata-600" aria-hidden /> <span className="truncate">{dados.nome}</span></h3>
          <button type="button" onClick={() => setEditando(false)} aria-label="Fechar modal do pacote" className="modal-pacote-fechar grid h-9 w-9 shrink-0 place-items-center rounded-lg text-stone-500 transition hover:bg-stone-100 hover:text-stone-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mata-500">
            <X size={18} aria-hidden />
          </button>
        </div>
        {detalhes.pessoa.id ? (
          <Link href={`/admin/participantes/${detalhes.pessoa.id}`} className="modal-pacote-perfil flex min-h-16 items-center gap-3 rounded-xl border border-stone-200 bg-stone-50 px-3 py-2.5 transition hover:border-mata-300 hover:bg-mata-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mata-500">
            <Avatar nome={detalhes.pessoa.nome} foto={detalhes.pessoa.foto} tamanho={40} className="ring-0" />
            <span className="min-w-0 flex-1">
              <span className="block text-[11px] font-medium text-stone-500">Pacote de</span>
              <span className="block truncate text-sm font-semibold text-stone-900">{detalhes.pessoa.nome}</span>
              <span className="mt-0.5 block text-xs font-medium text-mata-700">Abrir ficha técnica</span>
            </span>
            <ArrowUpRight size={17} className="shrink-0 text-stone-500" aria-hidden />
          </Link>
        ) : (
          <div className="flex min-h-16 items-center gap-3 rounded-xl border border-stone-200 bg-stone-50 px-3 py-2.5">
            <Avatar nome={detalhes.pessoa.nome} foto={detalhes.pessoa.foto} tamanho={40} className="ring-0" />
            <span className="min-w-0"><span className="block text-[11px] font-medium text-stone-500">Pacote de</span><span className="block truncate text-sm font-semibold text-stone-900">{detalhes.pessoa.nome}</span></span>
          </div>
        )}
        <div>
          <label className="rotulo" htmlFor={`ep-n-${pacoteId}`}>Nome do pacote</label>
          <input id={`ep-n-${pacoteId}`} name="nome" required maxLength={80} defaultValue={dados.nome} className="campo" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="rotulo" htmlFor={`ep-v-${pacoteId}`}>Valor pago (R$)</label>
            <input id={`ep-v-${pacoteId}`} name="valor" inputMode="decimal" defaultValue={dados.valor != null ? dados.valor.toFixed(2).replace(".", ",") : ""} placeholder="vazio = cortesia" className="campo tabular-nums" />
          </div>
          <div>
            <label className="rotulo" htmlFor={`ep-q-${pacoteId}`}>Número de créditos</label>
            <input id={`ep-q-${pacoteId}`} name="quantidade" type="number" min={1} max={100} required value={qtd} onChange={(e) => setQtd(e.target.value)} className="campo" />
          </div>
        </div>
        <div>
          <label className="rotulo" htmlFor={`ep-s-${pacoteId}`}>Situação do pagamento</label>
          <select id={`ep-s-${pacoteId}`} name="situacao" value={sit} onChange={(e) => setSit(e.target.value)} className="campo">
            <option value="pendente">Aguardando pagamento</option>
            <option value="informado">Para conferir</option>
            <option value="pago">Pago</option>
            <option value="cancelado">Cancelado</option>
          </select>
        </div>
        <div>
          <label className="rotulo" htmlFor={`ep-o-${pacoteId}`}>Observação</label>
          <input id={`ep-o-${pacoteId}`} name="observacao" maxLength={500} defaultValue={dados.observacao ?? ""} className="campo" />
        </div>
        <div className="space-y-1.5">
          <p className="rotulo">Comprovante de pagamento</p>
          {dados.comprovante && !remover ? (
            <div className="flex items-center gap-3 rounded-xl border-2 border-solid comprovante-anexado p-2.5">
              <button type="button" onClick={() => setVendo(true)} aria-label="Ver comprovante atual" className="shrink-0 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mata-500">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/api/comprovante/${dados.comprovante}`} alt="" className="h-12 w-12 rounded-lg object-cover" />
              </button>
              <button type="button" onClick={() => setVendo(true)} className="inline-flex items-center gap-1.5 text-xs font-medium text-mata-700 hover:underline"><FileImage size={14} aria-hidden /> Ver comprovante atual</button>
            </div>
          ) : (
            <label className="flex cursor-pointer items-center gap-3 rounded-xl border-2 border-dashed border-stone-200 bg-stone-50 p-2.5 transition hover:border-mata-300">
              {local
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={local} alt="Comprovante escolhido" className="h-12 w-12 rounded-lg object-cover" />
                : <span className="grid h-12 w-12 place-items-center rounded-lg bg-white text-stone-400 ring-1 ring-stone-200"><ImagePlus size={18} aria-hidden /></span>}
              <span className="text-xs text-stone-500">{local ? "Toque para trocar a imagem" : "Toque para anexar foto, print ou PDF"}</span>
              <input type="file" name="comprovante" accept={ACEITA_COMPROVANTE} className="sr-only" onChange={(e) => escolher(e.currentTarget, e.target.files?.[0])} />
            </label>
          )}
          {otimizando && <p className="text-xs text-stone-500">{convertendoPdf ? "Convertendo o PDF…" : "Otimizando a imagem…"}</p>}
          {erroFoto && <p className="text-xs text-red-700">{erroFoto}</p>}
          {dados.comprovante && remover && (
            <p className="flex flex-wrap items-center gap-3 text-xs">
              <input type="hidden" name="remover_comprovante" value="on" />
              <span className="text-red-700">Comprovante será removido ao salvar.</span>
              <button type="button" onClick={() => setRemover(false)} className="font-medium text-mata-700 hover:underline">Desfazer</button>
            </p>
          )}
        </div>
        <p className="ajuda">Reduzir remove os últimos créditos que não foram usados nem cedidos. Marcar como pago libera os créditos.</p>
        <dl className="grid grid-cols-[6rem_minmax(0,1fr)] gap-x-3 gap-y-1 rounded-lg bg-stone-50 p-3 text-xs">
          <dt className="text-stone-500">Criado em</dt>
          <dd className="font-medium text-stone-800">{detalhes.criadoEm}</dd>
          <dt className="text-stone-500">Origem</dt>
          <dd className="font-medium text-stone-800">{detalhes.lancadoPor ? `Lançado por ${detalhes.lancadoPor}` : "Comprado pelo participante"}</dd>
        </dl>
        <HistoricoConsumo pacoteId={pacoteId} />
        </div>
        <div className="modal-pacote-rodape flex shrink-0 items-center justify-between gap-2 border-t border-stone-100 bg-white px-5 py-3 max-sm:pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          {situacao === "pago" ? <span /> : <BotaoConfirmar pergunta="Excluir este pacote e seus créditos? Não dá para desfazer." confirmar="Sim, excluir" acima alinhar="esquerda" aoConfirmar={() => rodar(async () => { const r = await excluirPacoteAction(pacoteId); if (r.ok) setEditando(false); return r; })} disabled={pendente} className="btn-fantasma h-9 px-2.5 text-xs text-red-700">
            <Trash2 size={14} aria-hidden /> Excluir
          </BotaoConfirmar>}
          <span className="flex gap-2">
            <button type="button" className="btn-secundario h-9" onClick={() => setEditando(false)} disabled={pendente}>Fechar</button>
            <button type="submit" className="btn-primario h-9 min-w-32 max-sm:min-w-40" disabled={pendente || otimizando}>{pendente ? "Salvando…" : "Salvar"}</button>
          </span>
        </div>
      </form>
      {vendo && dados.comprovante && (
        <div role="dialog" aria-modal="true" aria-label="Comprovante de pagamento" className="fixed inset-0 z-[60] flex flex-col bg-stone-950/95">
          <div className="flex justify-end px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-3">
            <button type="button" onClick={() => setVendo(false)} aria-label="Fechar comprovante" className="grid h-10 w-10 place-items-center rounded-full bg-white/10 text-white transition hover:bg-white/20"><X size={20} aria-hidden /></button>
          </div>
          <div className="flex min-h-0 flex-1 items-center justify-center px-3" onClick={() => setVendo(false)}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/api/comprovante/${dados.comprovante}`} alt="Comprovante de pagamento" className="max-h-full max-w-full rounded-lg object-contain" onClick={(e) => e.stopPropagation()} />
          </div>
          <div className="px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
            <BotaoConfirmar pergunta="Excluir este comprovante? A exclusão vale ao salvar o pacote." confirmar="Sim, excluir" acima alinhar="esquerda" aoConfirmar={() => { setRemover(true); setVendo(false); }} className="inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-xs text-white/60 transition hover:bg-white/10 hover:text-red-300">
              <Trash2 size={13} aria-hidden /> Excluir
            </BotaoConfirmar>
          </div>
        </div>
      )}
    </div>
    , document.body);
  return (
    <>
      <Tag
        className={`cursor-pointer ${className ?? ""}`}
        tabIndex={0}
        aria-haspopup="dialog"
        title="Abrir pacote"
        onClick={abrir}
        onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); abrir(); } }}
      >
        {children}
      </Tag>
      {editor}
    </>
  );
}

/** Ação rápida na linha: confirmar o pagamento (sem abrir o modal). */
export function AcoesPacote({ pacoteId, situacao }: { pacoteId: string; situacao: "pendente" | "informado" | "pago" | "cancelado" }) {
  const { pendente, rodar } = useAcao();
  if (situacao === "pago" || situacao === "cancelado") return null;
  return (
    <div className="flex justify-end" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
      <button type="button" disabled={pendente} onClick={() => rodar(() => confirmarPacoteAction(pacoteId))} className="inline-flex h-9 items-center justify-center gap-1.5 rounded-md bg-mata-600 px-3 text-xs font-semibold text-white transition hover:bg-mata-800 active:scale-[0.98] disabled:opacity-50 max-lg:h-11">
        <Check size={14} aria-hidden /> Confirmar pagamento
      </button>
    </div>
  );
}

/** Usa um crédito da própria pessoa para quitar um débito. */
export function QuitarDebito({ inscricaoId, temCredito, origem = "inscricao" }: { inscricaoId: string; temCredito: boolean; origem?: "inscricao" | "candidatura" }) {
  const { pendente, rodar } = useAcao();
  return (
    <>
      <button
        type="button"
        disabled={pendente || !temCredito}
        title={temCredito ? undefined : "A pessoa não tem crédito disponível: lance um pacote primeiro"}
        onClick={() => rodar(() => quitarDebitoAction(inscricaoId, origem))}
        className="btn-secundario h-8 px-3 text-xs"
      >
        {pendente ? <Carregando /> : <Ticket size={15} className="shrink-0" aria-hidden />} Quitar com crédito
      </button>
      {origem === "candidatura" && (
        // Reunião: a coordenação pode dispensar a pessoa da contribuição, sem gastar crédito
        <button
          type="button"
          disabled={pendente}
          title="Dispensa a pessoa da contribuição desta reunião, sem gastar crédito"
          onClick={() => rodar(() => dispensarDebitoReuniaoAction(inscricaoId))}
          className="btn-fantasma ml-1.5 h-8 px-3 text-xs"
        >
          Dispensar
        </button>
      )}
    </>
  );
}

export type PessoaOpcao = { id: string; nome: string; foto?: string | null };
export type PlanoOpcao = { id: string; nome: string; quantidade: number; valor: number };

/** Formulário de lançamento de pacote. Com `pessoaFixa`, a pessoa já vem escolhida (ficha do participante). */
export function LancarPacote({ planos, pessoas, pessoaFixa }: { planos: PlanoOpcao[]; pessoas: PessoaOpcao[]; pessoaFixa?: PessoaOpcao }) {
  const router = useRouter();
  const [aberto, setAberto] = useState(false);
  const [plano, setPlano] = useState(planos[0]?.id ?? "personalizado");
  const [pendente, iniciar] = useTransition();
  const [pago, setPago] = useState(true);
  const { local, erro: erroFoto, otimizando, convertendoPdf, escolher } = useImagem("comprovante");
  const personalizado = plano === "personalizado";

  useEffect(() => {
    if (!aberto) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setAberto(false);
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [aberto]);

  if (!aberto) {
    return (
      <button type="button" className="inline-flex h-11 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-5 text-sm font-bold transition active:scale-[0.98] botao-lancar-pacote" onClick={() => setAberto(true)}>
        <Plus size={15} aria-hidden /> Lançar pacote
      </button>
    );
  }

  return (
    <>
    {/* No desktop o formulário vira uma gaveta à direita (no celular continua no próprio cartão) */}
    <div className="gaveta-fundo fixed inset-0 z-40 hidden bg-stone-950/60 lg:block" onClick={() => setAberto(false)} aria-hidden />
    <form
      data-lancar-aberto
      className="w-full rounded-2xl border border-stone-200 bg-white shadow-sm lg:gaveta-direita-lg lg:fixed lg:inset-y-0 lg:right-0 lg:z-50 lg:flex lg:max-w-md lg:flex-col lg:overflow-hidden lg:rounded-none lg:rounded-l-2xl lg:border-0 lg:shadow-2xl"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        iniciar(async () => {
          const r = await lancarPacoteAction(fd);
          if (r.erro) { toast(r.erro, "erro"); return; }
          toast(r.ok ?? "Pacote lançado.", "ok");
          setAberto(false);
          router.refresh();
        });
      }}
    >
      <div className="space-y-3 p-4 lg:min-h-0 lg:flex-1 lg:space-y-4 lg:overflow-y-auto lg:overscroll-contain lg:p-5">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-stone-900">Lançar pacote{pessoaFixa ? ` para ${pessoaFixa.nome}` : ""}</h3>
        <button type="button" onClick={() => setAberto(false)} className="grid h-8 w-8 place-items-center rounded-full text-stone-500 hover:bg-stone-100" aria-label="Fechar"><X size={16} /></button>
      </div>
      <div className="grid gap-3">
        {pessoaFixa ? (
          <input type="hidden" name="usuario_id" value={pessoaFixa.id} />
        ) : (
          <div>
            <label className="rotulo" htmlFor="lp-pessoa">Pessoa</label>
            <BuscaPessoa id="lp-pessoa" name="usuario_id" opcoes={pessoas} />
          </div>
        )}
        <div>
          <label className="rotulo" htmlFor="lp-plano">Pacote</label>
          <select id="lp-plano" name="plano_id" value={plano} onChange={(e) => setPlano(e.target.value)} className="campo">
            {planos.map((p) => <option key={p.id} value={p.id}>{p.nome} — {p.quantidade} créditos, {p.valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</option>)}
            <option value="personalizado">Personalizado…</option>
          </select>
        </div>
        {personalizado && (
          <>
            <div>
              <label className="rotulo" htmlFor="lp-nome">Nome do pacote</label>
              <input id="lp-nome" name="nome" required maxLength={80} className="campo" placeholder="Ex.: Cortesia" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="rotulo" htmlFor="lp-qtd">Créditos</label>
                <input id="lp-qtd" name="quantidade" type="number" min={1} max={100} required className="campo" />
              </div>
              <div>
                <label className="rotulo" htmlFor="lp-valor">Valor (R$)</label>
                <input id="lp-valor" name="valor" inputMode="decimal" className="campo" placeholder="vazio = cortesia" />
              </div>
            </div>
          </>
        )}
        <div>
          <label className="rotulo" htmlFor="lp-obs">Observação (opcional)</label>
          <input id="lp-obs" name="observacao" maxLength={500} className="campo" placeholder="Ex.: pago em dinheiro no ritual 512" />
        </div>
      </div>
      {pago && (
        <div className="space-y-1.5">
          <p className="rotulo">Comprovante de pagamento (opcional)</p>
          <label className={`flex cursor-pointer items-center gap-3 rounded-xl border-2 p-2.5 transition ${local ? "border-solid comprovante-anexado" : "border-dashed border-stone-200 bg-stone-50 hover:border-mata-300"}`}>
            {local
              // eslint-disable-next-line @next/next/no-img-element
              ? <img src={local} alt="Comprovante escolhido" className="h-12 w-12 rounded-lg object-cover" />
              : <span className="grid h-12 w-12 place-items-center rounded-lg bg-white text-stone-400 ring-1 ring-stone-200"><ImagePlus size={18} aria-hidden /></span>}
            <span className="text-xs text-stone-500">{local ? "Toque para trocar a imagem" : "Toque para anexar foto, print ou PDF"}</span>
            <input type="file" name="comprovante" accept={ACEITA_COMPROVANTE} className="sr-only" onChange={(e) => escolher(e.currentTarget, e.target.files?.[0])} />
          </label>
          {otimizando && <p className="text-xs text-stone-500">{convertendoPdf ? "Convertendo o PDF…" : "Otimizando a imagem…"}</p>}
          {erroFoto && <p className="text-xs text-red-700">{erroFoto}</p>}
        </div>
      )}
      <div className="flex items-center gap-3">
        {pago && <input type="hidden" name="pago" value="on" />}
        <button type="button" role="switch" aria-checked={pago} aria-labelledby="lp-pago-rotulo" onClick={() => setPago((v) => !v)}
          className={`relative h-7 w-12 shrink-0 rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mata-500 ${pago ? "bg-mata-600" : "bg-stone-300"}`}>
          <span aria-hidden className={`absolute top-0.5 left-0.5 h-6 w-6 rounded-full bg-white shadow transition-transform ${pago ? "translate-x-5" : ""}`} />
        </button>
        <span id="lp-pago-rotulo" className="text-sm text-stone-700">Pagamento já recebido <span className="text-stone-500">(libera os créditos agora)</span></span>
      </div>
      <p className="ajuda">Sem marcar, o pacote fica aguardando e os créditos só liberam quando você confirmar o pagamento.</p>
      </div>
      <div className="flex justify-end gap-2 px-4 pb-4 lg:shrink-0 lg:border-t lg:border-stone-100 lg:bg-white lg:px-5 lg:py-3.5">
        <button type="button" className="btn-secundario h-10 rounded-full px-5" onClick={() => setAberto(false)} disabled={pendente}>Cancelar</button>
        <button type="submit" className="h-10 min-w-48 rounded-full px-6 text-sm font-bold transition active:scale-[0.98] disabled:opacity-60 botao-lancar-pacote" disabled={pendente || otimizando}>{pendente ? "Lançando…" : "Lançar pacote"}</button>
      </div>
    </form>
    </>
  );
}

/**
 * Cabeçalho do histórico: as abas à esquerda e, à direita, o botão que mostra ou esconde os filtros.
 * Os filtros começam ocultos; o número no botão diz quantos estão ativos.
 */
export function CabecalhoComFiltros({ abas, filtros }: { abas: ReactNode; filtros: ReactNode }) {
  const router = useRouter();
  const sp = useSearchParams();
  const [aberto, setAberto] = useState(false);
  const ativos = ["usuario", "acao", "de", "ate"].filter((c) => sp.get(c)).length;
  return (
    <>
      <div className="flex min-h-16 flex-wrap items-center justify-between gap-3 border-b border-[#dadde1] px-4 py-2 md:py-0">
        <h2 className="text-sm font-semibold text-stone-800 md:hidden">Movimentações</h2>
        {abas}
        <div className="flex items-center gap-2">
        {ativos > 0 && (
          <button type="button" onClick={() => { const p = new URLSearchParams({ aba: "historico" }); const q = sp.get("q"); if (q) p.set("q", q); router.replace(`/admin/creditos?${p}`, { scroll: false }); }} className="btn-fantasma hidden h-9 shrink-0 px-3 text-sm sm:inline-flex">Limpar filtros</button>
        )}
        <button
          type="button"
          onClick={() => setAberto((v) => !v)}
          aria-expanded={aberto}
          aria-controls="filtros-historico"
          className={"inline-flex h-9 items-center gap-1.5 rounded-md border px-3 text-sm font-semibold transition max-lg:h-11 " + (aberto || ativos ? "border-mata-300 bg-mata-50 text-mata-700" : "border-[#dadde1] bg-white text-[#1c1e21] hover:bg-[#f5f6f7]")}
        >
          <SlidersHorizontal size={15} aria-hidden /> Filtros
          {ativos > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-mata-600 px-1.5 text-[11px] font-bold text-white tabular-nums">{ativos}</span>}
        </button>
        </div>
      </div>
      {aberto && (
        <div id="filtros-historico" className="flex flex-col gap-3 border-b border-[#dadde1] bg-[#f5f6f7] px-4 py-4 sm:px-6 lg:flex-row lg:items-start lg:justify-between">
          {filtros}
          {ativos > 0 && (
            <button type="button" onClick={() => { const p = new URLSearchParams({ aba: "historico" }); const q = sp.get("q"); if (q) p.set("q", q); router.replace(`/admin/creditos?${p}`, { scroll: false }); }} className="btn-fantasma h-11 shrink-0 px-3 text-sm sm:hidden">Limpar filtros</button>
          )}
        </div>
      )}
    </>
  );
}

/** Filtros do histórico (pessoa, ação e período), guardados na URL. */
export function FiltrosHistorico({ pessoas }: { pessoas: PessoaOpcao[] }) {
  const router = useRouter();
  const sp = useSearchParams();
  const [pendente, iniciar] = useTransition();
  const aplicar = (chave: string, valor: string) => {
    const p = new URLSearchParams(sp);
    if (valor) p.set(chave, valor); else p.delete(chave);
    p.set("aba", "historico");
    iniciar(() => router.replace(`/admin/creditos?${p}`, { scroll: false }));
  };
  const v = (c: string) => sp.get(c) ?? "";
  return (
    <div className="grid min-w-0 flex-1 grid-cols-2 gap-3 sm:flex sm:flex-wrap sm:items-center max-sm:[&>select]:h-11 max-sm:[&>select]:text-base">
      <select value={v("acao")} onChange={(e) => aplicar("acao", e.target.value)} className="campo col-span-2 h-10 w-full text-sm sm:col-span-1 sm:h-9 sm:w-auto sm:max-w-48" aria-label="Filtrar por ação">
        <option value="">Todas as ações</option>
        {Object.entries(ROTULO_ACAO).map(([k, r]) => <option key={k} value={k}>{r}</option>)}
      </select>
      <select value={v("usuario")} onChange={(e) => aplicar("usuario", e.target.value)} className="campo col-span-2 h-10 w-full text-sm sm:col-span-1 sm:h-9 sm:w-auto sm:max-w-48" aria-label="Filtrar por pessoa">
        <option value="">Todas as pessoas</option>
        {pessoas.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
      </select>
      <label className="min-w-0 text-xs font-medium text-stone-600">De<input type="date" value={v("de")} onChange={(e) => aplicar("de", e.target.value)} className="campo mt-1 h-11 w-full min-w-0 text-base sm:h-9 sm:w-auto sm:text-sm" /></label>
      <label className="min-w-0 text-xs font-medium text-stone-600">Até<input type="date" value={v("ate")} onChange={(e) => aplicar("ate", e.target.value)} className="campo mt-1 h-11 w-full min-w-0 text-base sm:h-9 sm:w-auto sm:text-sm" /></label>
      {pendente && <Carregando />}
    </div>
  );
}

export function ExportarHistoricoCsv({ cabecalho, linhas, nomeArquivo }: { cabecalho: string[]; linhas: string[][]; nomeArquivo: string }): ReactNode {
  const exportar = () => {
    const csv = [cabecalho, ...linhas].map((l) => l.map((c) => csvCampo(String(c))).join(";")).join("\r\n");
    const blob = new Blob([`﻿${csv}`], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = nomeArquivo;
    a.click();
    URL.revokeObjectURL(url);
  };
  return (
    // Celular: ícone quadrado ao lado da busca (mesma altura); a partir de sm mostra o texto
    <button type="button" onClick={exportar} disabled={!linhas.length} aria-label="Exportar CSV" title="Exportar CSV" className="btn-secundario h-11 w-11 shrink-0 px-0 text-sm sm:h-9 sm:w-auto sm:px-3">
      <Download size={15} aria-hidden /> <span className="hidden sm:inline">Exportar CSV</span>
    </button>
  );
}
