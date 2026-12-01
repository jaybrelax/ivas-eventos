"use client";

import { useRef, useState } from "react";
import { Bold, Italic, List, ListOrdered, Underline, Heading2, Heading3, Eye } from "lucide-react";
import { TextoFormatado } from "@/components/TextoFormatado";

export function EditorDescricao({ inicial = "" }: { inicial?: string }) {
  const [texto, setTexto] = useState(inicial);
  const [previa, setPrevia] = useState(false);
  const campo = useRef<HTMLTextAreaElement>(null);

  const aplicar = (antes: string, depois = "", linha = false) => {
    const el = campo.current;
    if (!el) return;
    const inicio = linha ? texto.lastIndexOf("\n", el.selectionStart - 1) + 1 : el.selectionStart;
    const fim = el.selectionEnd;
    const selecionado = texto.slice(inicio, fim);
    const novo = texto.slice(0, inicio) + antes + (selecionado || (linha ? "Título ou item" : "texto")) + depois + texto.slice(fim);
    setTexto(novo);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(inicio + antes.length, inicio + antes.length + (selecionado || (linha ? "Título ou item" : "texto")).length);
    });
  };

  const ferramentas = [
    { nome: "Negrito", icone: Bold, acao: () => aplicar("**", "**") },
    { nome: "Itálico", icone: Italic, acao: () => aplicar("*", "*") },
    { nome: "Sublinhado", icone: Underline, acao: () => aplicar("__", "__") },
    { nome: "Subtítulo", icone: Heading2, acao: () => aplicar("## ", "", true) },
    { nome: "Subtítulo menor", icone: Heading3, acao: () => aplicar("### ", "", true) },
    { nome: "Lista", icone: List, acao: () => aplicar("- ", "", true) },
    { nome: "Lista numerada", icone: ListOrdered, acao: () => aplicar("1. ", "", true) },
  ];

  return <div className="editor-descricao overflow-hidden rounded-xl border border-stone-200 bg-white">
    <div className="flex flex-wrap items-center gap-1 border-b border-stone-200 p-2" role="toolbar" aria-label="Formatação da descrição">
      {ferramentas.map(({ nome, icone: Icone, acao }) => <button key={nome} type="button" title={nome} aria-label={nome} onClick={acao} className="grid h-9 w-9 cursor-pointer place-items-center rounded-lg text-stone-600 transition hover:bg-violet-100 hover:text-violet-800 focus-visible:outline-2 focus-visible:outline-violet-500"><Icone size={17} /></button>)}
      <span className="mx-1 h-6 w-px bg-stone-200" aria-hidden="true" />
      <button type="button" aria-pressed={previa} onClick={() => setPrevia((v) => !v)} className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold text-stone-600 hover:bg-violet-100"><Eye size={16} /> {previa ? "Editar" : "Prévia"}</button>
    </div>
    <textarea ref={campo} id="descricao" name="descricao" rows={7} maxLength={5000} value={texto} onChange={(e) => setTexto(e.target.value)} className={`w-full resize-y bg-transparent px-3.5 py-3 text-sm leading-relaxed text-stone-900 outline-none placeholder:text-stone-400 ${previa ? "sr-only" : "block"}`} placeholder="Informações específicas sobre este evento" />
    {previa && <div className="min-h-40 px-3.5 py-3 text-sm text-stone-700">{texto.trim() ? <TextoFormatado texto={texto} /> : <span className="text-stone-400">A prévia aparecerá aqui.</span>}</div>}
    <p className="border-t border-stone-100 px-3.5 py-2 text-xs text-stone-500">Selecione o texto e use a barra para formatar. {texto.length}/5000 caracteres</p>
  </div>;
}
