"use client";

import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { Check, Crown, Search, Shield, UserPlus, Users, X } from "lucide-react";
import { Avatar } from "@/components/Avatar";
import { Aviso } from "@/components/ui";
import type { Dose } from "@/lib/doses";
import type { PessoaReuniao } from "@/lib/reuniao";
import { incluirPresencaReuniaoAction } from "../actions";
import { ModalDosagemEquipe } from "../ModalDosagemEquipe";
import { AcoesListaContexto } from "../Participantes";

/** Presenças confirmadas da reunião, com acesso à dosagem da equipe. */
export function ParticipantesReuniao({ eventoId, pessoas, disponiveis, podeIncluir, doses, acoes }: {
  eventoId: string;
  pessoas: PessoaReuniao[];
  disponiveis: { id: string; nome: string; foto: string | null }[];
  podeIncluir: boolean;
  doses: Record<string, Dose[]>;
  acoes?: ReactNode;
}) {
  const [busca, setBusca] = useState("");
  const [mostrarDisponiveis, setMostrarDisponiveis] = useState(false);
  const [msg, setMsg] = useState<{ ok?: string; erro?: string }>();
  const [pendente, iniciar] = useTransition();
  const buscaRef = useRef<HTMLInputElement>(null);
  const [aberto, setAberto] = useState<string | null>(null);
  const [chamadaAtiva, setChamadaAtiva] = useState(false);
  const [presentes, setPresentes] = useState<Set<string>>(new Set());
  const [carregouChamada, setCarregouChamada] = useState(false);
  const chaveChamada = `chamada-${eventoId}`;
  useEffect(() => {
    try {
      const salvo = JSON.parse(localStorage.getItem(chaveChamada) ?? "null") as { ativa?: boolean; presentes?: string[] } | null;
      if (salvo) { setChamadaAtiva(!!salvo.ativa); setPresentes(new Set(salvo.presentes ?? [])); }
    } catch { /* A chamada continua disponível nesta página sem armazenamento local. */ }
    setCarregouChamada(true);
  }, [chaveChamada]);
  useEffect(() => {
    if (!carregouChamada) return;
    try { localStorage.setItem(chaveChamada, JSON.stringify({ ativa: chamadaAtiva, presentes: [...presentes] })); } catch { /* idem */ }
  }, [chamadaAtiva, presentes, chaveChamada, carregouChamada]);
  const marcar = (id: string) => setPresentes((atual) => {
    const proximo = new Set(atual);
    if (proximo.has(id)) proximo.delete(id); else proximo.add(id);
    return proximo;
  });
  const normalizar = (nome: string) => nome.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const termo = normalizar(busca.trim());
  const lista = pessoas.filter((p) => normalizar(p.nome).includes(termo));
  const naoConfirmados = podeIncluir && (termo.replace(/[^a-z]/g, "").length >= 3 || (mostrarDisponiveis && !termo))
    ? disponiveis.filter((p) => normalizar(p.nome).includes(termo))
    : [];
  const atual = pessoas.find((p) => p.id === aberto);
  return (
    <AcoesListaContexto.Provider value={{ chamada: podeIncluir ? { ativa: chamadaAtiva, alternar: () => setChamadaAtiva((v) => !v) } : undefined }}>
    <section className="space-y-3 p-3.5 sm:p-4 md:p-5" aria-label="Participantes confirmados">
      <div className="flex items-center justify-between gap-3 md:hidden">
        <div className="flex items-center gap-3">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-mata-50 text-mata-600"><Users size={18} aria-hidden /></span>
          <h2 className="cartao-titulo">Lista de presença <span className="font-normal text-stone-400">({pessoas.length})</span></h2>
        </div>
        {acoes}
      </div>
      {msg && <Aviso tipo={msg.erro ? "erro" : "ok"}>{msg.erro ?? msg.ok}</Aviso>}
      {podeIncluir && chamadaAtiva && (
        <div className="animate-surgir flex flex-wrap items-center gap-2 rounded-xl border-l-4 border-emerald-500 bg-gradient-to-r from-emerald-100/80 to-white px-3 py-2 ring-1 ring-emerald-100">
          <Check size={16} className="shrink-0 text-emerald-700" aria-hidden />
          <p className="min-w-0 flex-1 text-sm leading-tight font-semibold text-emerald-900">
            Chamada <span className="block text-xs font-normal text-emerald-800/80">{pessoas.filter((p) => presentes.has(p.id)).length} de {pessoas.length} presentes</span>
          </p>
          <button type="button" onClick={() => setChamadaAtiva(false)} className="inline-flex h-8 items-center gap-1 rounded-lg bg-emerald-700 px-3 text-xs font-semibold text-white transition hover:bg-emerald-800">
            <X size={13} aria-hidden /> Encerrar chamada
          </button>
        </div>
      )}
      <div className="flex items-center gap-2">
        <label className="relative block min-w-0 flex-1 sm:max-w-xs">
          <Search size={15} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-stone-400" aria-hidden />
          <input ref={buscaRef} type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar nome" aria-label="Buscar participante" className="campo h-11 w-full pl-9 text-sm md:h-9" />
        </label>
        {podeIncluir && <button type="button" onClick={() => { setMostrarDisponiveis((v) => !v); buscaRef.current?.focus(); }} aria-label="Adicionar pessoa à presença" aria-expanded={mostrarDisponiveis} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-stone-200 bg-white text-mata-700 transition hover:bg-mata-50 md:h-9 md:w-9"><UserPlus size={19} aria-hidden /></button>}
      </div>
      <p className="text-xs font-semibold tracking-wider text-stone-500 uppercase">Confirmados <span className="tabular-nums">({lista.length})</span></p>
      {lista.length ? <ul className="space-y-2">
        {lista.map((p) => <li key={p.id}>
          <button type="button" onClick={() => chamadaAtiva && podeIncluir ? marcar(p.id) : setAberto(p.id)} aria-label={chamadaAtiva && podeIncluir ? `Marcar presença de ${p.nome}` : `Registrar a dosagem de ${p.nome}`} aria-pressed={chamadaAtiva && podeIncluir ? presentes.has(p.id) : undefined} className={`linha-participante-presenca flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition hover:bg-mata-50 ${chamadaAtiva && presentes.has(p.id) ? "border-l-[3px] border-emerald-500 bg-emerald-100/70" : "bg-stone-50"}`}>
            <Avatar nome={p.nome} foto={p.foto} tamanho={38} className={chamadaAtiva && presentes.has(p.id) ? "ring-[3px]! ring-emerald-500! ring-offset-1" : undefined} />
            <span className="min-w-0 flex-1 truncate text-sm font-semibold text-stone-900">{p.nome}</span>
            <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${p.mestre ? "bg-mata-100 text-mata-800" : "selo-guardiao-reuniao bg-sky-100 text-sky-800"}`}>
              {p.mestre ? <Crown size={11} aria-hidden /> : <Shield size={11} aria-hidden />}
              {p.mestre ? "Mestre" : p.sexo === "feminino" ? "Guardiã" : "Guardião"}
            </span>
            {(doses[p.id] ?? []).some((d) => d.ml > 0) && <span className="shrink-0 rounded-lg bg-amber-100 px-2.5 py-1 text-base font-extrabold tabular-nums leading-none text-amber-800 ring-1 ring-amber-300/70">{(doses[p.id] ?? []).reduce((n, d) => n + d.ml, 0)} <span className="text-xs font-bold">ml</span></span>}
          </button>
        </li>)}
      </ul> : <p className="py-6 text-center text-sm text-stone-500">{pessoas.length ? "Ninguém encontrado." : "Ninguém confirmou presença ainda."}</p>}
      {naoConfirmados.length > 0 && <div className="border-t border-stone-200/80 pt-3">
        <p className="pb-2 text-xs font-semibold tracking-wider text-stone-500 uppercase">Não confirmados <span className="tabular-nums">({naoConfirmados.length})</span></p>
        <ul className="space-y-1.5">
          {naoConfirmados.slice(0, 20).map((p) => <li key={p.id} className="flex min-w-0 items-center gap-2.5 rounded-xl bg-stone-50 px-2.5 py-2">
            <Avatar nome={p.nome} foto={p.foto} tamanho={32} />
            <span className="min-w-0 flex-1 truncate text-sm font-medium text-stone-800">{p.nome}</span>
            <button type="button" disabled={pendente} onClick={() => iniciar(async () => setMsg(await incluirPresencaReuniaoAction(eventoId, p.id)))} className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg bg-mata-50 px-2.5 text-xs font-semibold text-mata-800 transition hover:bg-mata-100 disabled:opacity-50" aria-label={`Adicionar ${p.nome}`}><UserPlus size={14} aria-hidden /> Adicionar</button>
          </li>)}
        </ul>
        {naoConfirmados.length > 20 && <p className="pt-2 text-xs text-stone-500">Refine a busca para ver mais pessoas.</p>}
      </div>}
      {atual && <ModalDosagemEquipe eventoId={eventoId} pessoa={atual} rotulo={atual.mestre ? "Mestre" : atual.sexo === "feminino" ? "Guardiã" : "Guardião"} inicial={doses[atual.id] ?? []} fechar={() => setAberto(null)} />}
    </section>
    </AcoesListaContexto.Provider>
  );
}
