"use client";

import { useLayoutEffect, useRef } from "react";

/**
 * Título em até 2 linhas. Se passar disso, a segunda linha continua com o começo da próxima palavra,
 * cortada na borda e apagada pelo fade (classe `titulo-fade-2`), em vez de a palavra sumir inteira.
 */
export function TituloFade({ texto, className, title }: { texto: string; className?: string; title?: string }) {
  const ref = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const span = ref.current;
    if (!span) return;
    const ajustar = () => {
      span.textContent = texto;
      const no = span.firstChild;
      if (!no || span.parentElement!.getBoundingClientRect().width === 0) return;
      const faixa = document.createRange();
      let topoAtual = -1;
      let linha = 0;
      let inicio2 = -1;
      let inicio3 = -1;
      for (let i = 0; i < texto.length; i++) {
        faixa.setStart(no, i);
        faixa.setEnd(no, i + 1);
        const r = faixa.getClientRects()[0];
        if (!r || r.width === 0) continue;
        if (topoAtual < 0) topoAtual = r.top;
        else if (r.top > topoAtual + 4) {
          linha++;
          topoAtual = r.top;
          if (linha === 1) inicio2 = i;
          else if (linha === 2) { inicio3 = i; break; }
        }
      }
      if (inicio3 < 0 || inicio2 < 0) return; // cabe em duas linhas
      const espaco = texto.indexOf(" ", inicio3);
      const fimPalavra = espaco < 0 ? texto.length : espaco;
      const resto = document.createElement("span");
      resto.style.whiteSpace = "nowrap";
      resto.textContent = texto.slice(inicio2, fimPalavra);
      span.textContent = texto.slice(0, inicio2);
      span.appendChild(resto);
    };
    ajustar();
    const alvo = span.parentElement!;
    let largura = alvo.getBoundingClientRect().width;
    const obs = new ResizeObserver(() => {
      const nova = alvo.getBoundingClientRect().width;
      if (Math.abs(nova - largura) > 0.5) { largura = nova; ajustar(); }
    });
    obs.observe(alvo);
    void document.fonts?.ready.then(ajustar);
    return () => obs.disconnect();
  }, [texto]);

  return (
    <h3 className={className} title={title} aria-label={texto}>
      <span key={texto} ref={ref}>{texto}</span>
    </h3>
  );
}
