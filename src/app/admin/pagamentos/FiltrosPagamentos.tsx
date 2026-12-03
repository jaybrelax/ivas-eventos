"use client";

import { useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { useRouter, useSearchParams } from "next/navigation";
import { LoaderCircle, SlidersHorizontal, X } from "lucide-react";
import { useDialogo } from "@/components/useDialogo";

const MESES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
const SITUACOES = [
  { valor: "pendente", rotulo: "Pendente" },
  { valor: "informado", rotulo: "Informado" },
  { valor: "pago", rotulo: "Contribuído" },
  { valor: "isento", rotulo: "Isento" },
  { valor: "na_hora", rotulo: "Na hora" },
  { valor: "credito", rotulo: "Crédito de pacote" },
];

function parametrosAtuais(sp: Pick<URLSearchParams, "get">) {
  const p = new URLSearchParams();
  for (const chave of ["ano", "mes", "evento", "pagamento"]) {
    const valor = sp.get(chave);
    if (valor) p.set(chave, valor);
  }
  return p;
}

/** O mês fica junto da navegação do ano. */
export function MesPagamentos() {
  const router = useRouter();
  const sp = useSearchParams();
  const [pendente, iniciar] = useTransition();
  return (
    <label className="relative inline-flex items-center">
      <span className="sr-only">Mês do relatório</span>
      <select
        value={sp.get("mes") ?? ""}
        onChange={(e) => {
          const p = parametrosAtuais(sp);
          if (e.target.value) p.set("mes", e.target.value); else p.delete("mes");
          iniciar(() => router.replace(`/admin/pagamentos?${p}`, { scroll: false }));
        }}
        className="campo h-10 w-auto max-w-44 pr-9 text-sm"
        aria-label="Escolher mês do relatório"
      >
        <option value="">Todos os meses</option>
        {MESES.map((mes, i) => <option key={mes} value={i + 1}>{mes}</option>)}
      </select>
      {pendente && <LoaderCircle size={14} className="pointer-events-none absolute right-3 animate-spin" aria-hidden />}
    </label>
  );
}

export function FiltrosPagamentos({ eventos }: { eventos: { id: string; titulo: string }[] }) {
  const router = useRouter();
  const sp = useSearchParams();
  const [pendente, iniciar] = useTransition();
  const [aberto, setAberto] = useState(false);
  const [eventoRascunho, setEventoRascunho] = useState("");
  const [situacaoRascunho, setSituacaoRascunho] = useState("");
  const dialogo = useRef<HTMLDivElement>(null);
  useDialogo(dialogo, () => setAberto(false), aberto);

  const evento = sp.get("evento") ?? "";
  const situacao = sp.get("pagamento") ?? "";
  const ativos = Number(!!evento) + Number(!!situacao);

  const atualizar = (proximoEvento: string, proximaSituacao: string) => {
    const p = parametrosAtuais(sp);
    if (proximoEvento) p.set("evento", proximoEvento); else p.delete("evento");
    if (proximaSituacao) p.set("pagamento", proximaSituacao); else p.delete("pagamento");
    setAberto(false);
    iniciar(() => router.replace(`/admin/pagamentos?${p}`, { scroll: false }));
  };

  return (
    <>
      <div className="flex items-center gap-2">
        <button type="button" className="btn-secundario inline-flex h-10 items-center gap-2 px-3.5 text-sm" aria-haspopup="dialog" aria-expanded={aberto}
          onClick={() => { setEventoRascunho(evento); setSituacaoRascunho(situacao); setAberto(true); }}>
          {pendente ? <LoaderCircle size={16} className="animate-spin" aria-hidden /> : <SlidersHorizontal size={16} aria-hidden />}
          Filtrar
          {ativos > 0 && <span className="grid min-w-5 place-items-center rounded-full bg-mata-100 px-1 text-[11px] font-bold text-mata-800">{ativos}</span>}
        </button>
        {ativos > 0 && <button type="button" className="min-h-10 px-2 text-xs font-medium text-stone-500 hover:text-stone-800" onClick={() => atualizar("", "")}>Limpar</button>}
      </div>
      {aberto && createPortal(
        <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-labelledby="titulo-filtros-pagamentos">
          <div className="absolute inset-0 bg-stone-950/65" onClick={() => setAberto(false)} />
          <div ref={dialogo} className="pagamentos-filtros-modal relative z-10 flex max-h-[calc(100dvh-1rem)] w-full max-w-md flex-col overflow-y-auto rounded-t-3xl bg-white shadow-2xl sm:rounded-2xl">
            <header className="flex items-start justify-between gap-3 border-b border-stone-200 px-5 py-4">
              <div>
                <h2 id="titulo-filtros-pagamentos" className="text-lg font-semibold text-stone-900">Filtrar pagamentos</h2>
                <p className="mt-0.5 text-sm text-stone-500">Escolha o evento e a situação.</p>
              </div>
              <button type="button" className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-stone-500 hover:bg-stone-100" aria-label="Fechar filtros" onClick={() => setAberto(false)}><X size={18} aria-hidden /></button>
            </header>
            <div className="space-y-4 px-5 py-5">
              <label className="block space-y-1.5">
                <span className="text-sm font-semibold text-stone-700">Evento</span>
                <select value={eventoRascunho} onChange={(e) => setEventoRascunho(e.target.value)} className="campo h-11 w-full text-sm">
                  <option value="">Todos os eventos</option>
                  {eventos.map((e) => <option key={e.id} value={e.id}>{e.titulo}</option>)}
                </select>
              </label>
              <label className="block space-y-1.5">
                <span className="text-sm font-semibold text-stone-700">Situação</span>
                <select value={situacaoRascunho} onChange={(e) => setSituacaoRascunho(e.target.value)} className="campo h-11 w-full text-sm">
                  <option value="">Todas as situações</option>
                  {SITUACOES.map((s) => <option key={s.valor} value={s.valor}>{s.rotulo}</option>)}
                </select>
              </label>
            </div>
            <footer className="flex items-center justify-between gap-3 border-t border-stone-200 px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
              <button type="button" className="min-h-11 px-2 text-sm font-medium text-stone-500 hover:text-stone-900" onClick={() => { setEventoRascunho(""); setSituacaoRascunho(""); }}>Limpar seleção</button>
              <button type="button" className="btn-primario min-h-11 px-5" onClick={() => atualizar(eventoRascunho, situacaoRascunho)}>Aplicar filtros</button>
            </footer>
          </div>
        </div>, document.body,
      )}
    </>
  );
}
