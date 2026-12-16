"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Check, ImagePlus, Package, Send, ShoppingBag, Star, Ticket, Upload, X } from "lucide-react";
import { CartaoPix } from "@/components/publico/CartaoPix";
import { useImagem } from "@/components/useImagem";
import { ACEITA_COMPROVANTE } from "@/lib/imagem";
import type { ChavePix } from "@/lib/types";
import { BotaoConfirmar } from "@/components/Confirmar";
import { toast } from "@/components/Toaster";
import { cederCreditosAction, comprarPacoteAction, localizarDestinatarioAction, quitarDebitoAction, quitarSelecionadosAction, quitarTodosDebitosAction } from "./creditos-actions";

type Resultado = { ok?: string; erro?: string };
export type PlanoVisivel = { id: string; nome: string; quantidade: number; valor: number; descricao: string | null; destaque?: boolean };

const formatoReal = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const formatoRealSemCentavos = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0, minimumFractionDigits: 0 });

function Mensagem({ r }: { r?: Resultado }) {
  if (!r) return null;
  if (r.erro) return <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700 ring-1 ring-red-200">{r.erro}</p>;
  if (r.ok) return <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-800 ring-1 ring-emerald-200">{r.ok}</p>;
  return null;
}

/** Compra de pacote: escolhe o plano, paga por Pix e avisa (comprovante opcional). Os créditos só liberam quando a coordenação confirmar. */
export function ComprarPacote({ planos, chavePix, className = "" }: { planos: PlanoVisivel[]; chavePix: ChavePix | null; className?: string }) {
  const router = useRouter();
  const [aberto, setAberto] = useState(false);
  const [planoId, setPlanoId] = useState<string | null>(null);
  const [msg, setMsg] = useState<Resultado>();
  const [pendente, iniciar] = useTransition();
  const { local, erro: erroFoto, otimizando, convertendoPdf, escolher } = useImagem("comprovante");
  const plano = planos.find((p) => p.id === planoId) ?? null;
  const painelRef = useRef<HTMLDivElement>(null);
  const comprovanteRef = useRef<HTMLDivElement>(null);
  // Depois de copiar o Pix, destaca o comprovante para a pessoa lembrar de voltar e anexar
  const [lembrarComprovante, setLembrarComprovante] = useState(false);
  const destacarComprovante = lembrarComprovante && !local;

  // Ao abrir a escolha de pacotes, rola a página até o painel inteiro ficar visível
  useEffect(() => {
    if (!aberto || !painelRef.current) return;
    // No celular o título "Escolha um pacote" sobe ao topo; no desktop basta mostrar o painel inteiro
    const celular = window.matchMedia("(max-width: 639px)").matches;
    painelRef.current.scrollIntoView({ behavior: "smooth", block: celular ? "start" : "nearest" });
  }, [aberto]);

  if (!planos.length) return <p className="self-center text-sm text-stone-500">Nenhum pacote está à venda no momento.</p>;

  if (!aberto) {
    return (
      <button type="button" className={`btn-primario ${className}`} onClick={() => { setAberto(true); setMsg(undefined); }}>
        <ShoppingBag size={16} aria-hidden /> Comprar pacote
      </button>
    );
  }

  const fechar = () => { setAberto(false); setPlanoId(null); setLembrarComprovante(false); };

  return (
    <div ref={painelRef} data-painel className="scroll-mt-24 w-full basis-full space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h3 className="flex items-center gap-2 text-lg font-semibold tracking-tight text-stone-900"><Package size={19} className="text-mata-700" aria-hidden /> {plano ? "Pagar o pacote" : "Escolha um pacote"}</h3>
        <button type="button" onClick={fechar} className="grid h-8 w-8 place-items-center rounded-full text-stone-500 hover:bg-stone-100" aria-label="Fechar"><X size={16} /></button>
      </div>

      {!plano && (
        <ul className="grid gap-2.5 sm:grid-cols-2 sm:gap-3">
          {planos.map((p) => (
            <li key={p.id} className="flex">
              <button
                type="button"
                onClick={() => { setPlanoId(p.id); setMsg(undefined); }}
                aria-label={`${p.nome}: ${p.quantidade} ${p.quantidade === 1 ? "crédito" : "créditos"} por ${formatoRealSemCentavos(p.valor)}`}
                className={`pacote-compra-card group relative flex w-full flex-col overflow-hidden rounded-2xl border bg-gradient-to-br p-3.5 text-left shadow-sm transition duration-200 hover:-translate-y-0.5 hover:shadow-cartao focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mata-600 active:scale-[0.99] sm:p-4 ${p.destaque ? "pacote-compra-destaque border-ouro-400 from-ouro-50 via-white to-ouro-100 ring-2 ring-ouro-300/60 hover:border-ouro-500" : "border-stone-200 from-white via-white to-mata-50 hover:border-mata-300"}`}
              >
                {p.destaque && <span className="pacote-compra-selo absolute top-0 right-0 inline-flex items-center gap-1 rounded-bl-xl bg-ouro-500 px-2.5 py-1 text-[11px] font-bold tracking-wide text-white uppercase"><Star size={12} aria-hidden /> Destaque</span>}
                <span aria-hidden className="pacote-compra-numero pointer-events-none absolute -right-3 -bottom-8 select-none text-[9rem] leading-none font-black tracking-tighter tabular-nums text-mata-100/80 transition duration-300 group-hover:text-mata-200/80">{p.quantidade}</span>
                <span className="pacote-compra-titulo relative text-base font-bold tracking-wide text-violet-700 sm:text-lg">{p.nome}</span>
                <span className="pacote-compra-detalhe relative mt-0.5 text-xs text-stone-500">{p.quantidade} {p.quantidade === 1 ? "crédito" : "créditos"} · 1 por ritual</span>
                <span aria-hidden className="relative mt-auto flex flex-wrap gap-1.5 pt-6">
                  {Array.from({ length: p.quantidade }, (_, i) => (
                    <span key={i} className="grid size-7 place-items-center rounded-full bg-mata-800">
                      <Ticket size={14} className="text-mata-100" />
                    </span>
                  ))}
                </span>
                <span className="pacote-compra-preco relative mt-1 text-xl font-semibold tracking-tight tabular-nums text-mata-800">{formatoRealSemCentavos(p.valor)}</span>
                {p.descricao && <span className="pacote-compra-descricao relative mt-1 text-sm text-stone-500">{p.descricao}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}

      {plano && (
        <form
          className="compra-pacote-form space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            setMsg(undefined);
            iniciar(async () => {
              const r = await comprarPacoteAction(plano.id, fd);
              setMsg(r);
              if (r.ok) { router.refresh(); setTimeout(fechar, 1800); }
            });
          }}
        >
          <div className="pacote-compra-resumo rounded-xl bg-mata-50/60 p-3 ring-1 ring-mata-100">
            <p className="text-sm font-semibold text-stone-900">{plano.nome}</p>
            <p className="text-xs text-stone-500">{plano.quantidade} {plano.quantidade === 1 ? "crédito" : "créditos"}</p>
            <p className="mt-1 text-xl font-semibold tabular-nums text-mata-800">{formatoReal(plano.valor)}</p>
          </div>

          {chavePix
            ? <CartaoPix chave={chavePix} valor={plano.valor} descricao={plano.nome} qrMenor onCopiado={() => { setLembrarComprovante(true); setTimeout(() => comprovanteRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }), 300); }} />
            : <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800 ring-1 ring-amber-200">A chave Pix ainda não está cadastrada. Fale com a coordenação para pagar.</p>}

          <div ref={comprovanteRef} className="scroll-mt-24 space-y-1.5">
            <p className={`text-xs font-medium ${destacarComprovante ? "text-violet-700" : "text-stone-600"}`}>{destacarComprovante ? "Pix copiado! Agora anexe o comprovante" : "Comprovante (opcional)"}</p>
            <label className={`flex cursor-pointer items-center gap-3 rounded-xl border-2 border-dashed p-3 transition ${destacarComprovante ? "comprovante-destaque border-violet-500 bg-violet-50 ring-4 ring-violet-500/25" : "border-stone-200 bg-stone-50 hover:border-mata-300"}`}>
              {local
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={local} alt="Comprovante escolhido" className="size-14 shrink-0 rounded-lg object-cover" />
                : <span className="grid size-14 shrink-0 place-items-center rounded-lg bg-white text-stone-400 ring-1 ring-stone-200"><ImagePlus size={20} /></span>}
              <span className={`text-xs ${destacarComprovante ? "font-semibold text-violet-700" : "text-stone-500"}`}>{local ? "Toque para trocar a imagem" : destacarComprovante ? "Já pagou? Toque aqui, anexe o comprovante e finalize para concluir seu pedido" : "Toque para enviar foto, print ou PDF do comprovante"}</span>
              <input type="file" name="comprovante" accept={ACEITA_COMPROVANTE} className="sr-only" onChange={(e) => escolher(e.currentTarget, e.target.files?.[0])} />
            </label>
            {otimizando && <p className="text-xs text-stone-500">{convertendoPdf ? "Convertendo o PDF…" : "Otimizando a imagem…"}</p>}
            {erroFoto && <p className="text-xs text-red-700">{erroFoto}</p>}
          </div>

          <Mensagem r={msg} />
          <div className="pacote-compra-instrucoes rounded-xl bg-amber-50 p-3 text-xs text-amber-900 ring-1 ring-amber-200">
            <p className="font-semibold">Antes de finalizar:</p>
            <ol className="mt-1 list-decimal space-y-0.5 pl-4">
              <li>Pague pelo QR Code ou pela chave Pix.</li>
              <li>Anexe o comprovante do pagamento aqui em cima.</li>
              <li>Toque em “Finalizar”.</li>
            </ol>
            <p className="mt-1.5 text-amber-800">Os créditos ficam disponíveis assim que a coordenação confirmar o pagamento.</p>
          </div>
          <div className="flex gap-2">
            <button type="button" className="btn-secundario flex-1" onClick={() => { setPlanoId(null); setLembrarComprovante(false); }} disabled={pendente}><ArrowLeft size={15} aria-hidden /> Voltar</button>
            <button type="submit" disabled={pendente || otimizando || !!msg?.ok} className="btn flex-1 bg-violet-600 text-white hover:bg-violet-700">
              {pendente ? <><Upload size={15} className="animate-pulse" aria-hidden /> Enviando…</> : "Finalizar"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

export type PacoteCedivel = { id: string; nome: string; cediveis: number };

/** Ceder créditos: escolhe o pacote e quantos, informa o e-mail, confirma com o nome da pessoa. Um botão só, sem card por crédito. */
type DestinatarioRecente = { id: string; nome: string; email: string };

export function CederCreditos({ pacotes, limite, permitirRecessao, destinatariosRecentes, className = "" }: { pacotes: PacoteCedivel[]; limite: number; permitirRecessao: boolean; destinatariosRecentes: DestinatarioRecente[]; className?: string }) {
  const router = useRouter();
  const [aberto, setAberto] = useState(false);
  const [pacoteId, setPacoteId] = useState(pacotes[0]?.id ?? "");
  const [qtd, setQtd] = useState("1");
  const [email, setEmail] = useState("");
  const [sugestoesAbertas, setSugestoesAbertas] = useState(false);
  const [destino, setDestino] = useState<string | null>(null);
  const [msg, setMsg] = useState<Resultado>();
  const [pendente, iniciar] = useTransition();

  const pacote = pacotes.find((p) => p.id === pacoteId) ?? pacotes[0] ?? null;
  const maximo = Math.min(pacote?.cediveis ?? 0, limite);
  const quantidade = Math.min(Math.max(1, Math.floor(Number(qtd) || 1)), maximo);

  const fechar = () => { setAberto(false); setEmail(""); setDestino(null); setQtd("1"); setMsg(undefined); setSugestoesAbertas(false); };

  if (!aberto) {
    return (
      <button type="button" className={`btn-secundario ${className}`} onClick={() => { setAberto(true); setMsg(undefined); }}>
        <Send size={15} aria-hidden /> Ceder créditos
      </button>
    );
  }

  return (
    <div data-painel className="w-full basis-full space-y-3 rounded-2xl bg-stone-50 p-3 ring-1 ring-stone-200 sm:p-4">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-sm font-semibold text-stone-900">Ceder créditos</h3>
        <button type="button" onClick={fechar} className="grid h-8 w-8 place-items-center rounded-full text-stone-500 hover:bg-stone-100" aria-label="Fechar"><X size={16} /></button>
      </div>

      <p className="text-xs leading-relaxed text-stone-500">Você pode ceder até {maximo} crédito(s) deste pacote, respeitando o limite de metade do seu saldo atual.</p>
      {!destino ? (
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            setMsg(undefined);
            iniciar(async () => {
              const r = await localizarDestinatarioAction(email);
              if (r.nome) setDestino(r.nome); else setMsg({ erro: r.erro });
            });
          }}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="rotulo" htmlFor="ceder-pacote">Pacote</label>
              <select id="ceder-pacote" value={pacote?.id ?? ""} onChange={(e) => { setPacoteId(e.target.value); setQtd("1"); }} className="campo h-10 text-sm">
                {pacotes.map((p) => <option key={p.id} value={p.id}>{p.nome} · {p.cediveis} disponíveis</option>)}
              </select>
            </div>
            <div>
              <label className="rotulo" htmlFor="ceder-qtd">Quantidade</label>
              <input id="ceder-qtd" type="number" inputMode="numeric" min={1} max={maximo} value={qtd} onChange={(e) => setQtd(e.target.value)} className="campo h-10 text-sm tabular-nums" />
            </div>
          </div>
          <div className="relative">
            <label className="rotulo" htmlFor="ceder-email">E-mail de quem vai receber</label>
            <input
              id="ceder-email" type="email" required autoComplete="off" value={email}
              onFocus={() => setSugestoesAbertas(true)}
              onBlur={() => setTimeout(() => setSugestoesAbertas(false), 120)}
              onChange={(e) => { setEmail(e.target.value); setSugestoesAbertas(true); }}
              placeholder="pessoa@email.com" className="campo h-10 text-sm"
              aria-autocomplete="list" aria-controls="ceder-destinatarios-recentes" aria-expanded={sugestoesAbertas && destinatariosRecentes.length > 0}
            />
            {sugestoesAbertas && destinatariosRecentes.length > 0 && (
              <ul id="ceder-destinatarios-recentes" role="listbox" aria-label="Pessoas que receberam créditos recentemente" className="absolute inset-x-0 top-full z-20 mt-1 overflow-hidden rounded-xl border border-stone-200 bg-white p-1 shadow-lg">
                <li className="px-2.5 py-1.5 text-[11px] font-medium text-stone-500">Destinatários recentes</li>
                {destinatariosRecentes.map((p) => (
                  <li key={p.id}>
                    <button
                      type="button" role="option" aria-selected={email === p.email} className="flex w-full flex-col rounded-lg px-2.5 py-2 text-left transition hover:bg-mata-50 focus-visible:bg-mata-50 focus-visible:outline-none"
                      onPointerDown={(e) => e.preventDefault()}
                      onClick={() => { setEmail(p.email); setSugestoesAbertas(false); setMsg(undefined); }}
                    >
                      <span className="text-sm font-medium text-stone-800">{p.nome}</span>
                      <span className="text-xs text-stone-500">{p.email}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <Mensagem r={msg} />
          <div className="flex gap-2">
            <button type="button" className="btn-secundario h-9 flex-1 text-xs" onClick={fechar} disabled={pendente}>Cancelar</button>
            <button type="submit" className="btn-primario h-9 flex-1 text-xs" disabled={pendente || !email.trim() || maximo < 1}>{pendente ? "Procurando…" : "Continuar"}</button>
          </div>
        </form>
      ) : (
        <div className="space-y-3">
          <p className="text-sm text-stone-800">
            Ceder <strong>{quantidade} {quantidade === 1 ? "crédito" : "créditos"}</strong> do pacote <strong>{pacote?.nome}</strong> para <strong>{destino}</strong>?
          </p>
          <p className="text-xs text-stone-500">Depois da cessão, só essa pessoa poderá usar esses créditos.{permitirRecessao ? " Ela poderá cedê-los novamente, conforme as regras do Instituto." : " Eles não poderão ser cedidos de novo enquanto essa opção estiver desativada."}</p>
          <Mensagem r={msg} />
          <div className="flex gap-2">
            <button type="button" className="btn-secundario h-9 flex-1 text-xs" onClick={() => { setDestino(null); setMsg(undefined); }} disabled={pendente}>Voltar</button>
            <button
              type="button"
              className="btn-primario h-9 flex-1 text-xs"
              disabled={pendente || !!msg?.ok || !pacote}
              onClick={() => {
                if (!pacote) return;
                iniciar(async () => {
                  const r = await cederCreditosAction(pacote.id, quantidade, email);
                  setMsg(r);
                  if (r.ok) { router.refresh(); setTimeout(fechar, 1800); }
                });
              }}
            >
              {pendente ? "Cedendo…" : "Confirmar cessão"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/** Quitar débitos com o próprio saldo: um botão por débito ou "Quitar todos" (vai até onde o saldo der). */
function useQuitar() {
  const router = useRouter();
  const [pendente, iniciar] = useTransition();
  const rodar = (fn: () => Promise<Resultado>) => iniciar(async () => {
    const r = await fn();
    if (r.erro) toast(r.erro, "erro");
    else if (r.ok) toast(r.ok, "ok");
    router.refresh();
  });
  return { pendente, rodar };
}

export function QuitarDebito({ inscricaoId, origem = "inscricao" }: { inscricaoId: string; origem?: "inscricao" | "candidatura" }) {
  const { pendente, rodar } = useQuitar();
  return (
    <BotaoConfirmar pergunta="Usar 1 crédito para quitar esta participação?" confirmar="Sim, quitar" alinhar="esquerda" disabled={pendente} aoConfirmar={() => rodar(() => quitarDebitoAction(inscricaoId, origem))}
      className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full bg-white px-3 text-xs font-semibold text-red-800 ring-1 ring-red-200 transition hover:bg-red-100 disabled:opacity-60">
      <Ticket size={13} aria-hidden /> {pendente ? "Quitando…" : "Quitar com 1 crédito"}
    </BotaoConfirmar>
  );
}

export function QuitarTodosDebitos({ debitos, disponiveis }: { debitos: number; disponiveis: number }) {
  const { pendente, rodar } = useQuitar();
  const usar = Math.min(debitos, disponiveis);
  return (
    <BotaoConfirmar pergunta={`Usar ${usar} ${usar === 1 ? "crédito" : "créditos"} para quitar ${usar === debitos ? "todos os débitos" : `${usar} dos ${debitos} débitos`}?`} confirmar="Sim, quitar" alinhar="esquerda" disabled={pendente} aoConfirmar={() => rodar(quitarTodosDebitosAction)}
      className="inline-flex h-9 items-center gap-1.5 rounded-full bg-red-700 px-4 text-xs font-semibold text-white transition hover:bg-red-800 disabled:opacity-60">
      <Ticket size={14} aria-hidden /> {pendente ? "Quitando…" : usar === debitos ? "Quitar todos" : `Quitar ${usar} com meu saldo`}
    </BotaoConfirmar>
  );
}

export type DebitoLista = { id: string; origem: "inscricao" | "candidatura"; rotulo: string };

/** Lista de débitos com caixa de seleção à esquerda: marque quais participações quitar e use "Quitar selecionados". */
export function QuitarSelecionados({ debitos, disponiveis }: { debitos: DebitoLista[]; disponiveis: number }) {
  const { pendente, rodar } = useQuitar();
  const [marcados, setMarcados] = useState<string[]>([]);
  const chave = (d: DebitoLista) => `${d.origem}:${d.id}`;
  const cheio = marcados.length >= disponiveis;
  const alternar = (d: DebitoLista) => setMarcados((atual) => {
    const k = chave(d);
    if (atual.includes(k)) return atual.filter((x) => x !== k);
    return atual.length >= disponiveis ? atual : [...atual, k];
  });
  const escolhidos = debitos.filter((d) => marcados.includes(chave(d)));
  const n = escolhidos.length;
  return (
    <>
      <ul className="mt-2 space-y-1 text-red-800">
        {debitos.map((d) => {
          const on = marcados.includes(chave(d));
          const bloqueado = !on && cheio;
          return (
            <li key={chave(d)}>
              <label className={`flex min-h-10 cursor-pointer items-center gap-3 rounded-lg px-1 ${bloqueado ? "opacity-50" : ""}`}>
                <input type="checkbox" className="peer sr-only" checked={on} disabled={bloqueado || pendente} onChange={() => alternar(d)} />
                <span aria-hidden className={`grid size-5 shrink-0 place-items-center rounded-md ring-1 transition ${on ? "bg-red-700 text-white ring-red-700" : "bg-white ring-red-300"} peer-focus-visible:ring-2 peer-focus-visible:ring-red-500`}>
                  {on && <Check size={14} strokeWidth={3} />}
                </span>
                <span>{d.rotulo}</span>
              </label>
            </li>
          );
        })}
      </ul>
      {disponiveis < debitos.length && <p className="mt-1 text-xs text-red-700">Seu saldo cobre {disponiveis} {disponiveis === 1 ? "participação" : "participações"}.</p>}
      <div className="mt-3 flex justify-end max-sm:[&>*]:w-full">
        <BotaoConfirmar pergunta={`Usar ${n} ${n === 1 ? "crédito" : "créditos"} para quitar ${n === 1 ? "a participação marcada" : `as ${n} participações marcadas`}?`} confirmar="Sim, quitar" alinhar="esquerda" disabled={pendente || n === 0}
          aoConfirmar={() => rodar(async () => { const r = await quitarSelecionadosAction(escolhidos.map((d) => ({ id: d.id, origem: d.origem }))); if (r.ok) setMarcados([]); return r; })}
          className="inline-flex h-9 items-center gap-1.5 rounded-full bg-red-700 px-4 text-xs font-semibold text-white transition hover:bg-red-800 disabled:cursor-not-allowed disabled:opacity-50 max-sm:h-11 max-sm:w-full max-sm:justify-center">
          <Ticket size={14} aria-hidden /> {pendente ? "Quitando…" : n > 0 ? `Quitar selecionados (${n})` : "Quitar selecionados"}
        </BotaoConfirmar>
      </div>
    </>
  );
}
