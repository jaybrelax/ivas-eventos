"use client";

import { useEffect, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { Check, LoaderCircle, Send } from "lucide-react";
import { enviarListaParticipantesWebhook } from "./webhook-actions";

type DadosWebhookLista = { eventoId: string; eventoNome: string };

/** Item final do menu da engrenagem, com confirmação antes de acionar o fluxo externo. */
export function useWebhookListaMenuItem(dados?: DadosWebhookLista) {
  const [aberto, setAberto] = useState(false);
  const [resultado, setResultado] = useState<{ ok?: string; erro?: string }>();
  const [pendente, iniciar] = useTransition();

  useEffect(() => {
    if (!aberto) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && !pendente && setAberto(false);
    const rolagem = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("keydown", esc);
      document.body.style.overflow = rolagem;
    };
  }, [aberto, pendente]);

  const item = dados && <button role="menuitem" type="button" onClick={() => { setResultado(undefined); setAberto(true); }} className="webhook-menuitem flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-left text-sm font-medium text-stone-700 transition hover:bg-violet-50 active:bg-violet-100" data-fechar-menu>
    <Send size={16} className="text-violet-700" aria-hidden /> Enviar lista
  </button>;

  const modal = aberto && dados ? createPortal(
    <div role="alertdialog" aria-modal="true" aria-labelledby="webhook-lista-titulo" aria-describedby="webhook-lista-descricao" className="fixed inset-0 z-[80] flex items-end justify-center sm:items-center sm:p-4">
      <button type="button" aria-label="Fechar confirmação" className="modal-inscricao-fundo fixed inset-0 bg-stone-950/70 backdrop-blur-sm" onClick={() => !pendente && setAberto(false)} />
      <section className="modal-inscricao-painel relative z-10 w-full max-w-md overflow-hidden rounded-t-3xl bg-white text-stone-900 shadow-2xl sm:rounded-3xl">
        <header className="border-b border-stone-100 px-5 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-violet-100 text-violet-700"><Send size={18} aria-hidden /></span>
            <div className="min-w-0">
              <h2 id="webhook-lista-titulo" className="text-lg font-semibold">Enviar lista de participantes?</h2>
              <p className="text-sm text-stone-500">Confirme o evento antes de iniciar o envio.</p>
            </div>
          </div>
        </header>
        <div className="webhook-confirm-body space-y-3 p-5 text-sm sm:p-6">
          <p id="webhook-lista-descricao">O fluxo externo será acionado para processar a lista de participantes deste evento.</p>
          <div className="webhook-confirm-evento rounded-xl px-3.5 py-3">
            <p className="text-xs font-semibold uppercase tracking-wide">Evento</p>
            <p className="mt-1 break-words font-semibold">{dados.eventoNome}</p>
          </div>
          {resultado && <p role="status" className={resultado.ok ? "webhook-confirm-ok rounded-xl px-3 py-2" : "webhook-confirm-erro rounded-xl px-3 py-2"}>{resultado.ok ?? resultado.erro}</p>}
        </div>
        <footer className="flex flex-col-reverse gap-2 border-t border-stone-100 bg-stone-50/70 p-4 sm:flex-row sm:justify-end sm:px-6">
          {resultado?.ok ? <button type="button" className="btn-primario inline-flex min-h-11 items-center justify-center gap-2 px-4" onClick={() => setAberto(false)}><Check size={16} /> Fechar</button> : <>
            <button type="button" className="btn-secundario min-h-11 px-4" disabled={pendente} onClick={() => setAberto(false)}>Cancelar</button>
            <button type="button" className="btn-primario inline-flex min-h-11 items-center justify-center gap-2 px-4" disabled={pendente} onClick={() => iniciar(async () => setResultado(await enviarListaParticipantesWebhook(dados.eventoId)))}>
              {pendente ? <LoaderCircle size={16} className="animate-spin" /> : <Send size={16} />} {pendente ? "Enviando…" : resultado?.erro ? "Tentar novamente" : "Enviar lista"}
            </button>
          </>}
        </footer>
      </section>
    </div>,
    document.body,
  ) : null;

  return { item, modal };
}
