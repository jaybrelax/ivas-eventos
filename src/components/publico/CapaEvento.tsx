"use client";

import { useEffect, useRef, useState } from "react";
import { criarSol, mix, smooth } from "./formacaoSol";
import { amostrarCapa, paletaInicial, type Amostra, type Paleta } from "./paletaCapa";

// A capa começa a entrar durante o último brilho do sol.
const inicioCapa = 2.5;
const duracaoTransicao = 1.1;

type Props = { corCapa?: string | null; src: string; srcSet?: string; sizes?: string; alt: string };

function transicao(de: Paleta, para: Paleta, p: number): Paleta {
  if (p >= 1) return para;
  return de.map((cor, i) => cor.map((c, j) => Math.round(mix(c, para[i][j], p)))) as Paleta;
}

export function CapaEvento(props: Props) {
  return <CapaAnimada key={props.src} {...props} />;
}

function limparMascara(foto: HTMLImageElement) {
  foto.style.maskImage = foto.style.webkitMaskImage = "";
  foto.style.transform = "";
  foto.parentElement?.style.removeProperty("--mascara-fundo");
}

function CapaAnimada({ corCapa, src, srcSet, sizes, alt }: Props) {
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

    const inicio = performance.now();
    const largura = canvas.clientWidth || 400;
    canvas.width = canvas.height = Math.round(largura * Math.min(2, window.devicePixelRatio));
    canvas.dataset.animando = "true";
    const inicial = paletaInicial(corCapa);
    let amostra: Amostra | undefined;
    let inicioCor = 0;
    let inicioVoo = inicioCapa;
    let quadro = 0;
    let ultimo = -Infinity;

    const mostrar = () => {
      cancelAnimationFrame(quadro);
      foto.style.opacity = "1";
      limparMascara(foto);
      setExibir(true);
    };
    const pronta = () => foto.complete && foto.naturalWidth > 0;

    let desenharSol: ReturnType<typeof criarSol>;
    try {
      desenharSol = criarSol(ctx);
    } catch {
      mostrar();
      return;
    }

    const animar = (agora: number) => {
      try {
        const t = (agora - inicio) / 1000;
        const intervalo = t >= inicioCapa && !amostra ? 40 : 1000 / 60;
        if (Math.floor(agora / intervalo) !== Math.floor(ultimo / intervalo)) {
          ultimo = agora;
          if (!amostra && pronta()) {
            amostra = amostrarCapa(foto, inicial);
            inicioCor = t;
            // Em rede lenta preserva a curva inteira, sem acelerar a saída do sol.
            inicioVoo = Math.max(t, inicioCapa);
          }
          const cores = amostra ? transicao(inicial, amostra.cores, smooth(t, inicioCor, inicioCor + .32)) : inicial;
          if (t < inicioVoo || !amostra) {
            desenharSol(t, cores);
            if (t >= inicioCapa && foto.complete) return; // conserva o sol em caso de erro
          } else {
            const p = (t - inicioVoo) / duracaoTransicao;
            if (p >= 1) return mostrar();
            // Sinaliza ao CSS que a foto começou a surgir: fundo e sombra do card entram em fade.
            canvas.dataset.voando = "true";
            foto.closest(".entrada-evento")?.setAttribute("data-capa-voando", "");
            desenharSol(t, cores, p);
            // A foto é revelada por uma máscara circular de borda suave que cresce a partir do centro.
            const e = 1 - (1 - smooth(p, 0, 1)) ** 3;
            const raio = e * 120; // 100% = canto do quadrado; a borda suave precisa passar dele
            const mascara = `radial-gradient(circle at 50% 50%, #000 ${raio - 22}%, transparent ${raio}%)`;
            foto.style.opacity = "1";
            foto.style.maskImage = foto.style.webkitMaskImage = mascara;
            // O fundo sólido cresce junto, um pouco à frente, como um halo que anuncia a foto.
            const f = 1 - (1 - smooth(p, 0, .88)) ** 3;
            const raioFundo = f * 130; // termina com o card inteiro sólido (borda interna em 100%)
            foto.parentElement?.style.setProperty("--mascara-fundo", `radial-gradient(circle at 50% 50%, #000 ${raioFundo - 30}%, transparent ${raioFundo}%)`);
            // Scale up: a foto cresce de 94% a 100% e termina (0,85 s) antes de os selos entrarem (1 s).
            const q = Math.min(1, (t - inicioVoo) / .85);
            foto.style.transform = `scale(${.94 + .06 * (1 - (1 - q) ** 3)})`;
          }
        }
        quadro = requestAnimationFrame(animar);
      } catch {
        // A foto permanece acessível mesmo se o navegador perder o contexto 2D.
        mostrar();
      }
    };
    movimento.addEventListener("change", mostrar);
    quadro = requestAnimationFrame(animar);
    return () => {
      cancelAnimationFrame(quadro);
      movimento.removeEventListener("change", mostrar);
    };
  }, [corCapa, exibir]);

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
        className={`relative h-full w-full object-contain ${exibir ? "" : "opacity-0 motion-reduce:opacity-100"}`}
      />
      {!exibir && (
        <>
          <canvas ref={tela} aria-hidden="true" className="capa-sol pointer-events-none absolute inset-0 h-full w-full motion-reduce:hidden" />
        </>
      )}
    </>
  );
}
