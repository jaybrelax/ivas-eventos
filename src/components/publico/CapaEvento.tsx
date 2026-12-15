"use client";

import { useEffect, useRef, useState } from "react";
import { criarSol, duracaoFormacao } from "./formacaoSol";
import { criarParticulas, duracaoParticulas, trajetorias } from "./particulasCapa";

type Props = { src: string; srcSet?: string; sizes?: string; alt: string };

export function CapaEvento(props: Props) {
  return <CapaAnimada key={props.src} {...props} />;
}

function CapaAnimada({ src, srcSet, sizes, alt }: Props) {
  const img = useRef<HTMLImageElement>(null);
  const tela = useRef<HTMLCanvasElement>(null);
  const [exibir, setExibir] = useState(false);

  useEffect(() => {
    const foto = img.current;
    const canvas = tela.current;
    if (!foto || !canvas) return;

    const movimento = window.matchMedia("(prefers-reduced-motion: reduce)");
    const ctx = canvas.getContext("2d");
    if (movimento.matches || !ctx) {
      setExibir(true);
      return;
    }

    let ativo = true;
    let quadro = 0;
    let pronta = false;
    let falhou = false;
    let inicioVoo = 0;
    let pontos: ReturnType<typeof trajetorias> | undefined;
    let particulas: ReturnType<typeof criarParticulas> | undefined;
    const largura = canvas.clientWidth || 400;
    // Dimensão múltipla da grade para encaixar as peças sem frestas.
    const colunas = largura < 380 || navigator.hardwareConcurrency <= 4 ? 32 : 44;
    const pixels = largura * Math.min(2, window.devicePixelRatio);
    canvas.width = canvas.height = Math.ceil(pixels / colunas) * colunas;

    const parar = () => {
      ativo = false;
      cancelAnimationFrame(quadro);
      foto.removeEventListener("load", carregar);
      foto.removeEventListener("error", erro);
      movimento.removeEventListener("change", mostrar);
    };
    const mostrar = () => {
      parar();
      setExibir(true);
    };
    const erro = () => {
      falhou = true;
    };
    const carregar = async () => {
      // Em uma troca de srcSet, decode pode ser interrompido pelo navegador.
      const url = foto.currentSrc;
      try {
        await foto.decode();
      } catch {
        if (!foto.naturalWidth) return;
      }
      if (ativo && url === foto.currentSrc) pronta = true;
    };

    foto.addEventListener("load", carregar);
    foto.addEventListener("error", erro);
    movimento.addEventListener("change", mostrar);
    if (foto.complete) {
      if (foto.naturalWidth) void carregar();
      else erro();
    }

    try {
      const desenharSol = criarSol(ctx);
      const inicio = performance.now();
      let ultimo = -Infinity;
      const animar = (agora: number) => {
        if (!ativo) return;
        try {
          const t = (agora - inicio) / 1000;
          // Limita a 60 desenhos/s mesmo em telas de 120 ou 144 Hz.
          if (Math.floor(agora / (1000 / 60)) === Math.floor(ultimo / (1000 / 60))) {
            quadro = requestAnimationFrame(animar);
            return;
          }
          if (!particulas) {
            // Aproveita a pausa depois do brilho para calcular as trajetórias.
            if (t >= 3.8 && !falhou) pontos ??= trajetorias(colunas);
            // A foto em cache também espera a formação. Em rede lenta o degradê continua.
            if (t < duracaoFormacao || pronta || falhou || agora - ultimo >= 40) {
              desenharSol(t);
              ultimo = agora;
            }
            if (t >= duracaoFormacao) {
              if (falhou) return parar(); // mantém o sol no lugar da imagem quebrada
              if (pronta && pontos) {
                particulas = criarParticulas(ctx, foto, colunas, pontos);
                inicioVoo = agora;
              }
            }
          } else {
            const tempo = (agora - inicioVoo) / 1000;
            if (tempo >= duracaoParticulas) return mostrar();
            particulas(tempo);
            ultimo = agora;
          }
          quadro = requestAnimationFrame(animar);
        } catch {
          mostrar();
        }
      };
      quadro = requestAnimationFrame(animar);
    } catch {
      mostrar();
    }
    return parar;
  }, [exibir]);

  return (
    <>
      {/* A requisição responsiva começa no HTML inicial, antes da hidratação. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        ref={img}
        src={src}
        srcSet={srcSet}
        sizes={sizes}
        fetchPriority="high"
        decoding="async"
        alt={alt}
        className={`relative h-full w-full object-cover ${exibir ? "" : "opacity-0 motion-reduce:opacity-100"}`}
      />
      {!exibir && (
        <canvas
          ref={tela}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full motion-reduce:hidden"
        />
      )}
    </>
  );
}
