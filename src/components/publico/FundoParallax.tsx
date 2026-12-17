"use client";

import { useEffect, useRef } from "react";

/** Quanto a imagem acompanha a rolagem: 0 = rola junto com a página; 1 = fica parada. */
const VELOCIDADE = 0.55;

/**
 * Capa desfocada no fundo do topo com efeito parallax: ao rolar, a imagem sobe bem mais devagar
 * que o conteúdo. Funciona também no celular (onde `background-attachment: fixed` não funciona)
 * e respeita quem pediu menos movimento no sistema.
 */
export function FundoParallax({ src }: { src: string }) {
  const ref = useRef<HTMLImageElement>(null);

  useEffect(() => {
    const img = ref.current;
    if (!img || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let quadro = 0;
    const mover = () => {
      quadro = 0;
      const caixa = img.parentElement!.getBoundingClientRect();
      if (caixa.bottom < 0) return; // topo já saiu da tela: não precisa mexer
      // Limita o deslocamento à sobra da imagem (acima e abaixo do topo, na escala final 1) menos a margem do desfoque
      const folga = Math.max(0, (img.offsetHeight - caixa.height) / 2 - 24);
      const deslocamento = Math.min(Math.max(0, -caixa.top) * VELOCIDADE, folga);
      img.style.transform = `translate3d(0, ${deslocamento}px, 0)`;
    };
    const aoRolar = () => {
      if (!quadro) quadro = requestAnimationFrame(mover);
    };
    mover();
    window.addEventListener("scroll", aoRolar, { passive: true });
    window.addEventListener("resize", aoRolar);
    return () => {
      cancelAnimationFrame(quadro);
      window.removeEventListener("scroll", aoRolar);
      window.removeEventListener("resize", aoRolar);
    };
  }, []);

  return (
    // containerType: as medidas do topo (cqw/cqh) definem o tamanho da imagem sem depender do JavaScript
    <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden" style={{ containerType: "size" }}>
      {/* Sempre preenche o topo todo (cobre largura e altura, com 12% de sobra para o desfoque e o parallax) e
          começa maior, reduzindo até a escala 1 sem nunca deixar a borda aparecer. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        ref={ref}
        src={src}
        alt=""
        style={{ width: "max(112cqw, 112cqh)" }}
        className="absolute top-1/2 left-1/2 aspect-square max-w-none -translate-x-1/2 -translate-y-1/2 object-cover fundo-capa-desfoque opacity-30 will-change-transform"
      />
    </div>
  );
}
