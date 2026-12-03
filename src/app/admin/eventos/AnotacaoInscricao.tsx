"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Check, LoaderCircle, NotebookPen, RotateCw } from "lucide-react";
import { salvarAnotacaoAction } from "./participantes-actions";
import { salvarAnotacaoPessoaAction } from "@/app/admin/participantes/actions";

type Estado = "pronto" | "editando" | "salvando" | "salvo" | "erro";
type Props = { inicial: string | null } & (
  { eventoId: string; inscricaoId: string; usuarioId?: never } |
  { usuarioId: string; eventoId?: never; inscricaoId?: never }
);

export function AnotacaoInscricao({ eventoId, inscricaoId, usuarioId, inicial }: Props) {
  const daPessoa = !!usuarioId;
  const chave = usuarioId ?? inscricaoId;
  const [texto, setTexto] = useState(inicial ?? "");
  const [estado, setEstado] = useState<Estado>("pronto");
  const atual = useRef(inicial ?? "");
  const salvo = useRef(inicial ?? "");
  const gravando = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const montado = useRef(true);

  const salvar = useCallback(async () => {
    if (gravando.current || atual.current === salvo.current) return;
    gravando.current = true;
    if (montado.current) setEstado("salvando");
    try {
      while (atual.current !== salvo.current) {
        const versao = atual.current;
        const resultado = usuarioId
          ? await salvarAnotacaoPessoaAction(usuarioId, versao)
          : await salvarAnotacaoAction(eventoId!, inscricaoId!, versao);
        if (resultado.erro) {
          if (montado.current) setEstado("erro");
          return;
        }
        salvo.current = versao;
      }
      if (montado.current) setEstado("salvo");
    } catch {
      if (montado.current) setEstado("erro");
    } finally {
      gravando.current = false;
    }
  }, [eventoId, inscricaoId, usuarioId]);

  useEffect(() => {
    if (texto === salvo.current) return;
    timer.current = setTimeout(() => { timer.current = null; void salvar(); }, 800);
    return () => { if (timer.current) clearTimeout(timer.current); };
  }, [texto, salvar]);

  useEffect(() => {
    montado.current = true;
    return () => {
      montado.current = false;
      if (timer.current) clearTimeout(timer.current);
      void salvar();
    };
  }, [salvar]);

  return (
    <section className="modal-anotacao-card rounded-2xl border p-4 sm:p-5" aria-labelledby={`titulo-anotacao-${chave}`}>
      <div className="mb-3 flex items-start gap-3">
        <span className="modal-anotacao-icone grid h-9 w-9 shrink-0 place-items-center rounded-xl"><NotebookPen size={18} strokeWidth={1.8} aria-hidden /></span>
        <div className="min-w-0 flex-1">
          <h4 id={`titulo-anotacao-${chave}`} className="text-sm font-semibold">{daPessoa ? "Anotações da pessoa" : "Anotação"}</h4>
          <p className="modal-anotacao-ajuda mt-0.5 text-xs">{daPessoa ? "Informações gerais, visíveis apenas à equipe de gestão" : "Informação interna desta participação"}</p>
        </div>
      </div>
      <label className="sr-only" htmlFor={`anotacao-${chave}`}>{daPessoa ? "Anotações da pessoa" : "Anotação da participação"}</label>
      <textarea
        id={`anotacao-${chave}`}
        className="modal-anotacao-campo block min-h-28 w-full resize-y rounded-xl border px-3.5 py-3 text-sm leading-relaxed outline-none transition-colors"
        value={texto}
        maxLength={2000}
        rows={4}
        placeholder={daPessoa ? "Escreva uma informação importante sobre esta pessoa…" : "Escreva uma informação importante sobre esta participação…"}
        onChange={(e) => { const valor = e.target.value; atual.current = valor; setTexto(valor); setEstado("editando"); }}
        onBlur={() => { if (timer.current) clearTimeout(timer.current); void salvar(); }}
      />
      <div className="modal-anotacao-rodape mt-2 flex min-h-5 items-center justify-between gap-2 text-xs" aria-live="polite">
        <span>{estado === "erro" ? "Não foi possível salvar." : "Salva automaticamente"}</span>
        {estado === "salvando" && <span className="inline-flex items-center gap-1.5"><LoaderCircle size={13} className="animate-spin" aria-hidden /> Salvando…</span>}
        {estado === "salvo" && <span className="inline-flex items-center gap-1.5"><Check size={13} aria-hidden /> Salvo</span>}
        {estado === "erro" && <button type="button" className="modal-anotacao-tentar inline-flex min-h-8 items-center gap-1.5 rounded-lg px-2 font-semibold" onClick={() => void salvar()}><RotateCw size={13} aria-hidden /> Tentar novamente</button>}
      </div>
    </section>
  );
}
