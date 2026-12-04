"use client";

import { useRef, useState } from "react";
import { Bold, Italic, List, ListOrdered, Underline, Heading2, Heading3, Eye } from "lucide-react";
import { TextoFormatado } from "@/components/TextoFormatado";

export function EditorDescricao({ inicial = "" }: { inicial?: string }) {
  // O textarea normaliza quebras para \n; o valor salvo antes podia trazer \r\n
  const [texto, setTexto] = useState(() => inicial.replace(/\r\n?/g, "\n"));
  const [previa, setPrevia] = useState(false);
  const campo = useRef<HTMLTextAreaElement>(null);

  const selecionar = (el: HTMLTextAreaElement, de: number, ate: number) => {
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(de, ate);
    });
  };

  // Marca inline (negrito, itálico, sublinhado): envolve a seleção; já envolvida, desfaz
  const aplicar = (marca: string) => {
    const el = campo.current;
    if (!el) return;
    const t = marca.length;
    const { selectionStart: a, selectionEnd: b } = el;
    const sel = texto.slice(a, b);
    if (!sel) {
      setTexto(texto.slice(0, a) + marca + "texto" + marca + texto.slice(b));
      selecionar(el, a + t, a + t + 5);
      return;
    }
    // seleção já envolvida pela marca: desfaz ("*" não conta o "*" de um "**")
    const simples = t === 1 && (texto[a - 2] === "*" || texto[b + 1] === "*");
    if (!simples && texto.slice(a - t, a) === marca && texto.slice(b, b + t) === marca) {
      setTexto(texto.slice(0, a - t) + sel + texto.slice(b + t));
      selecionar(el, a - t, b - t);
      return;
    }
    // A marca precisa ficar colada no texto: espaços das pontas (o duplo clique do Windows
    // seleciona "palavra ") ficam fora, e cada linha é marcada à parte
    const novo = sel
      .split("\n")
      .map((l) => {
        const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(l)!;
        return m[2] ? m[1] + marca + m[2] + marca + m[3] : l;
      })
      .join("\n");
    setTexto(texto.slice(0, a) + novo + texto.slice(b));
    selecionar(el, a, a + novo.length);
  };

  // Marca de linha (título, lista): vale para todas as linhas tocadas pela seleção,
  // troca uma marca de linha anterior em vez de empilhar e, se já estiver aplicada, remove
  const aplicarLinha = (tipo: "##" | "###" | "-" | "1.") => {
    const el = campo.current;
    if (!el) return;
    const a = el.selectionStart;
    let b = el.selectionEnd;
    if (b > a && texto[b - 1] === "\n") b--;
    const ini = texto.lastIndexOf("\n", a - 1) + 1;
    const f = texto.indexOf("\n", b);
    const fim = f < 0 ? texto.length : f;
    const bloco = texto.slice(ini, fim);
    const MARCA = /^(?:#{2,3}[ \t]*|-[ \t]+|\d+\.[ \t]+)/;
    const prefixo = (k: number) => (tipo === "1." ? `${k + 1}. ` : `${tipo} `);
    const linhas = bloco.split("\n");
    const jaTem = bloco.trim() !== "" && linhas.every((l) => (tipo === "1." ? /^\d+\.[ \t]/.test(l) : l.startsWith(`${tipo} `)));
    const novas = linhas.map((l, k) => {
      if (!l.trim() && linhas.length > 1) return l;
      const limpa = l.replace(MARCA, "");
      return jaTem ? limpa : prefixo(k) + (limpa || (bloco.trim() ? "" : "Título ou item"));
    });
    const novoBloco = novas.join("\n");
    setTexto(texto.slice(0, ini) + novoBloco + texto.slice(fim));
    selecionar(el, ini, ini + novoBloco.length);
  };

  const ferramentas = [
    { nome: "Negrito", icone: Bold, acao: () => aplicar("**") },
    { nome: "Itálico", icone: Italic, acao: () => aplicar("*") },
    { nome: "Sublinhado", icone: Underline, acao: () => aplicar("__") },
    { nome: "Subtítulo", icone: Heading2, acao: () => aplicarLinha("##") },
    { nome: "Subtítulo menor", icone: Heading3, acao: () => aplicarLinha("###") },
    { nome: "Lista", icone: List, acao: () => aplicarLinha("-") },
    { nome: "Lista numerada", icone: ListOrdered, acao: () => aplicarLinha("1.") },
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
