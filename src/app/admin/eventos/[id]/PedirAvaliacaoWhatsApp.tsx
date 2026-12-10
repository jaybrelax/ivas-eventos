"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CheckCircle2, CircleAlert, Clock, Loader2, MessageCircle, MoreVertical, Search, Send, Square, X } from "lucide-react";
import { useDialogo } from "@/components/useDialogo";
import { Aviso } from "@/components/ui";
import { EXEMPLO_MODELO, preencherModelo } from "@/lib/whatsapp-modelos";
import { enviarPedidoAvaliacao, listarDestinatariosAvaliacao, type DestinatarioAvaliacao } from "./avaliacao-whatsapp-actions";

type Estado = "aguardando" | "enviando" | "enviado" | "erro";

const esperar = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Botão da aba Avaliações: escolhe quem recebe o pedido de avaliação pelo WhatsApp e o intervalo entre os envios. */
export function PedirAvaliacaoWhatsApp({ eventoId }: { eventoId: string }) {
  const [aberto, setAberto] = useState(false);
  const [menu, setMenu] = useState(false);
  const caixa = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menu) return;
    const fora = (e: MouseEvent) => { if (!caixa.current?.contains(e.target as Node)) setMenu(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setMenu(false); };
    document.addEventListener("mousedown", fora);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", fora); document.removeEventListener("keydown", esc); };
  }, [menu]);

  return (
    <>
      <div ref={caixa} className="relative shrink-0">
        <button type="button" onClick={() => setMenu((m) => !m)} aria-haspopup="menu" aria-expanded={menu} aria-label="Mais ações" className="grid h-10 w-10 place-items-center rounded-full text-stone-500 transition hover:bg-stone-100 hover:text-stone-800">
          <MoreVertical size={18} />
        </button>
        {menu && (
          <div role="menu" className="absolute top-full right-0 z-20 mt-1 w-64 rounded-xl border border-stone-200 bg-white p-1 shadow-xl">
            <button type="button" role="menuitem" onClick={() => { setMenu(false); setAberto(true); }} className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-left text-sm text-stone-800 hover:bg-stone-100">
              <MessageCircle size={16} className="text-emerald-600" /> Pedir avaliações pelo WhatsApp
            </button>
          </div>
        )}
      </div>
      {aberto && <Modal eventoId={eventoId} fechar={() => setAberto(false)} />}
    </>
  );
}

function Modal({ eventoId, fechar }: { eventoId: string; fechar: () => void }) {
  const dialogo = useRef<HTMLDivElement>(null);
  const [lista, setLista] = useState<DestinatarioAvaliacao[] | null>(null);
  const [texto, setTexto] = useState("");
  const [configurado, setConfigurado] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [marcados, setMarcados] = useState<Set<string>>(new Set());
  const [busca, setBusca] = useState("");
  const [intervalo, setIntervalo] = useState(30);
  const [estados, setEstados] = useState<Record<string, { estado: Estado; erro?: string }>>({});
  const [enviando, setEnviando] = useState(false);
  const parar = useRef(false);
  const aberto = useRef(true);

  const sair = () => { parar.current = true; fechar(); };
  useDialogo(dialogo, sair);
  // Marca "montado" no próprio efeito: o modo estrito do React roda montar, desmontar, montar, e sem isso a marca ficava falsa para sempre
  useEffect(() => {
    aberto.current = true;
    return () => { aberto.current = false; parar.current = true; };
  }, []);

  useEffect(() => {
    let vivo = true;
    void listarDestinatariosAvaliacao(eventoId).then((r) => {
      if (!vivo) return;
      if (r.erro || !r.destinatarios) return setErro(r.erro ?? "Não foi possível carregar os participantes.");
      setLista(r.destinatarios);
      setTexto(r.texto ?? "");
      setConfigurado(r.configurado ?? false);
      // Já vêm marcados quem tem telefone e ainda não avaliou
      setMarcados(new Set(r.destinatarios.filter((d) => d.temTelefone && !d.avaliou).map((d) => d.inscricaoId)));
    });
    return () => { vivo = false; };
  }, [eventoId]);

  const elegiveis = (lista ?? []).filter((d) => d.temTelefone);
  const visiveis = (lista ?? []).filter((d) => d.nome.toLowerCase().includes(busca.trim().toLowerCase()));
  const selecionados = elegiveis.filter((d) => marcados.has(d.inscricaoId));
  const alternar = (id: string) => setMarcados((m) => { const n = new Set(m); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const seg = Math.max(5, Math.min(600, Math.round(intervalo) || 30));
  const duracao = Math.max(0, selecionados.length - 1) * seg;
  const formatar = (s: number) => (s >= 60 ? `${Math.floor(s / 60)} min${s % 60 ? ` ${s % 60} s` : ""}` : `${s} s`);

  const enviar = async () => {
    parar.current = false;
    setEnviando(true);
    setEstados(Object.fromEntries(selecionados.map((d) => [d.inscricaoId, { estado: "aguardando" as Estado }])));
    try {
      for (let i = 0; i < selecionados.length; i++) {
        if (parar.current) break;
        const d = selecionados[i];
        setEstados((e) => ({ ...e, [d.inscricaoId]: { estado: "enviando" } }));
        const r = await enviarPedidoAvaliacao(eventoId, d.inscricaoId).catch((): { ok?: true; erro?: string } => ({ erro: "Falha de conexão." }));
        if (!aberto.current) break;
        setEstados((e) => ({ ...e, [d.inscricaoId]: r.ok ? { estado: "enviado" } : { estado: "erro", erro: r.erro } }));
        // Espera o intervalo antes do próximo, em fatias curtas para o botão Parar responder na hora
        if (i < selecionados.length - 1) for (let t = 0; t < seg * 10 && !parar.current; t++) await esperar(100);
      }
    } finally {
      // Sempre encerra a sessão de envio, mesmo com erro inesperado ou parada no meio
      if (aberto.current) {
        setEnviando(false);
        // Quem não chegou a ser enviado (envio parado) volta ao estado normal, sem o relógio de espera
        setEstados((e) => Object.fromEntries(Object.entries(e).filter(([, v]) => v.estado !== "aguardando" && v.estado !== "enviando")));
      }
    }
  };

  const enviados = Object.values(estados).filter((e) => e.estado === "enviado").length;
  const falhas = Object.values(estados).filter((e) => e.estado === "erro").length;
  const iniciou = Object.keys(estados).length > 0;

  return createPortal(
    <div ref={dialogo} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Pedir avaliações pelo WhatsApp" className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
      <div className="modal-inscricao-fundo fixed inset-0 bg-stone-950/60" onClick={enviando ? undefined : sair} />
      <div className="modal-inscricao-painel relative z-10 flex max-h-[92dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-3xl border border-stone-200 bg-white shadow-2xl sm:rounded-3xl">
        <header className="relative shrink-0 border-b border-stone-100 px-5 pt-5 pb-4">
          <button type="button" onClick={sair} className="absolute top-4 right-4 grid h-8 w-8 place-items-center rounded-full text-stone-400 transition hover:bg-stone-100 hover:text-stone-700" aria-label="Fechar"><X size={17} /></button>
          <h2 className="flex items-center gap-2 pr-8 text-lg font-semibold text-stone-900"><MessageCircle size={19} className="text-emerald-600" /> Pedir avaliações pelo WhatsApp</h2>
          <p className="mt-1 text-sm text-stone-500">Cada pessoa recebe um link para ver as participações dela e deixar a avaliação.</p>
        </header>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {erro && <Aviso>{erro}</Aviso>}
          {!lista && !erro && <div className="esqueleto h-40 rounded-2xl" aria-label="Carregando participantes" />}
          {lista && !configurado && <Aviso tipo="info">O WhatsApp ainda não está configurado. Preencha o endereço, a chave e a sessão em <Link href="/admin/configuracoes?secao=whatsapp" className="font-semibold underline">Configurações › WhatsApp</Link>.</Aviso>}

          {lista && (
            <>
              <div className="rounded-xl bg-emerald-50 p-3">
                <p className="mb-1 flex items-center justify-between gap-2 text-[11px] font-semibold tracking-wide text-emerald-800 uppercase">
                  <span>Mensagem (com dados de exemplo)</span>
                  <Link href="/admin/configuracoes?secao=whatsapp" className="font-semibold normal-case underline">Editar texto</Link>
                </p>
                <p className="text-sm leading-relaxed whitespace-pre-wrap text-stone-800">{preencherModelo(texto, EXEMPLO_MODELO) || "—"}</p>
              </div>

              <div>
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-medium text-stone-800">Quem recebe <span className="font-normal text-stone-500">· {selecionados.length} de {elegiveis.length}</span></p>
                  <div className="flex flex-wrap gap-1.5 text-xs">
                    <button type="button" disabled={enviando} onClick={() => setMarcados(new Set(elegiveis.filter((d) => !d.avaliou).map((d) => d.inscricaoId)))} className="chip bg-stone-100 text-stone-700 hover:bg-stone-200">Quem não avaliou</button>
                    <button type="button" disabled={enviando} onClick={() => setMarcados(new Set(elegiveis.map((d) => d.inscricaoId)))} className="chip bg-stone-100 text-stone-700 hover:bg-stone-200">Todos</button>
                    <button type="button" disabled={enviando} onClick={() => setMarcados(new Set())} className="chip bg-stone-100 text-stone-700 hover:bg-stone-200">Nenhum</button>
                  </div>
                </div>
                {lista.length > 8 && (
                  <div className="relative mb-2">
                    <Search size={15} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-stone-400" />
                    <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar participante" className="campo h-10 pl-9 text-sm" aria-label="Buscar participante" />
                  </div>
                )}
                {lista.length === 0 ? (
                  <p className="rounded-xl bg-stone-50 p-4 text-center text-sm text-stone-500">Nenhum participante confirmado neste ritual.</p>
                ) : (
                  <ul className="divide-y divide-stone-100 rounded-xl border border-stone-200">
                    {visiveis.map((d) => {
                      const s = estados[d.inscricaoId]?.estado;
                      return (
                        <li key={d.inscricaoId} className={d.temTelefone ? "" : "opacity-60"}>
                          <label className={`flex min-h-12 items-center gap-3 px-3 py-2 ${d.temTelefone && !enviando ? "cursor-pointer hover:bg-stone-50" : ""}`}>
                            <input type="checkbox" className="interruptor shrink-0" checked={marcados.has(d.inscricaoId) && d.temTelefone} disabled={!d.temTelefone || enviando} onChange={() => alternar(d.inscricaoId)} />
                            <span className="min-w-0 flex-1 truncate text-sm text-stone-800">{d.nome}</span>
                            {s === "enviando" && <Loader2 size={16} className="shrink-0 animate-spin text-stone-500" aria-label="Enviando" />}
                            {s === "enviado" && <CheckCircle2 size={17} className="shrink-0 text-emerald-600" aria-label="Enviado" />}
                            {s === "erro" && <span className="flex shrink-0 items-center gap-1 text-xs text-red-700" title={estados[d.inscricaoId]?.erro}><CircleAlert size={15} /> Falhou</span>}
                            {s === "aguardando" && <Clock size={15} className="shrink-0 text-stone-400" aria-label="Aguardando" />}
                            {!s && d.avaliou && <span className="chip shrink-0 bg-emerald-100 text-emerald-800">Já avaliou</span>}
                            {!s && !d.temTelefone && <span className="chip shrink-0 bg-stone-100 text-stone-600">Sem telefone</span>}
                          </label>
                          {s === "erro" && estados[d.inscricaoId]?.erro && <p className="px-3 pb-2 pl-12 text-xs text-red-700">{estados[d.inscricaoId]?.erro}</p>}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              <div>
                <label className="rotulo" htmlFor="intervalo-avaliacao">Intervalo entre cada envio (segundos)</label>
                <div className="flex items-center gap-3">
                  <input id="intervalo-avaliacao" type="number" inputMode="numeric" min={5} max={600} value={intervalo} disabled={enviando} onChange={(e) => setIntervalo(Number(e.target.value))} onBlur={() => setIntervalo(seg)} className="campo w-28 tabular-nums" />
                  <span className="text-xs text-stone-500">{selecionados.length > 1 ? `Duração total: cerca de ${formatar(duracao)}.` : "Vale a partir do segundo envio."}</span>
                </div>
                <p className="ajuda">Entre 5 e 600 segundos. Intervalos maiores (30 s ou mais) reduzem o risco de o WhatsApp bloquear o número por envio em massa.</p>
              </div>

              {enviando && <Aviso tipo="info">Mantenha esta janela aberta: os envios acontecem enquanto ela estiver na tela.</Aviso>}
              {iniciou && !enviando && <Aviso tipo={falhas ? "info" : "ok"}>{enviados} enviado(s){falhas ? ` · ${falhas} falha(s)` : ""}{parar.current && enviados + falhas < selecionados.length ? " · envio interrompido" : ""}.</Aviso>}
            </>
          )}
        </div>

        <footer className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-stone-100 bg-stone-50/60 px-5 py-3">
          {enviando ? (
            <button type="button" onClick={() => { parar.current = true; }} className="btn-perigo"><Square size={14} /> Parar envio</button>
          ) : (
            <>
              <button type="button" onClick={sair} className="btn-fantasma">Fechar</button>
              <button type="button" onClick={enviar} disabled={!lista || !configurado || selecionados.length === 0 || !texto.trim()} className="btn-primario">
                <Send size={16} /> Enviar para {selecionados.length} {selecionados.length === 1 ? "pessoa" : "pessoas"}
              </button>
            </>
          )}
        </footer>
      </div>
    </div>,
    document.body,
  );
}
