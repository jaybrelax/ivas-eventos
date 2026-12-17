"use client";

import { useEffect, useRef } from "react";

/**
 * Explosão única de partículas no instante em que a capa do evento surge (sem queda contínua).
 * O CapaEvento marca `data-capa-voando` no `.entrada-evento` quando a foto começa a se formar;
 * este canvas observa esse atributo, dispara a explosão a partir do centro da capa e para de
 * desenhar quando as partículas somem.
 */
export function ExplosaoCapa() {
  const tela = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = tela.current;
    const ctx = canvas?.getContext("2d");
    const hero = canvas?.parentElement;
    if (!canvas || !ctx || !hero || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
    const nucleos = nav.hardwareConcurrency || 4;
    const memoria = nav.deviceMemory ?? 4;
    let qualidade = nucleos <= 2 || memoria <= 2 ? .3 : nucleos <= 4 || memoria <= 4 ? .55 : 1;
    if (nav.connection?.saveData) qualidade = Math.min(qualidade, .4);
    const dpr = Math.min(qualidade < 1 ? 1.5 : 2, window.devicePixelRatio || 1);

    // Halo pronto numa imagem pequena: desenhar a imagem é mais leve que um degradê por partícula
    const halo = document.createElement("canvas");
    halo.width = halo.height = 32;
    const hctx = halo.getContext("2d")!;
    const hg = hctx.createRadialGradient(16, 16, 0, 16, 16, 16);
    hg.addColorStop(0, "rgba(255,255,255,1)");
    hg.addColorStop(.45, "rgba(255,255,255,.55)");
    hg.addColorStop(1, "rgba(255,255,255,0)");
    hctx.fillStyle = hg;
    hctx.fillRect(0, 0, 32, 32);

    type Particula = { x: number; y: number; vx: number; vy: number; r: number; alfa: number; idade: number; vida: number };
    const ARRASTO = 1.9; // freio do ar após a explosão (1/s)
    let particulas: Particula[] = [];
    let largura = 0, altura = 0, quadro = 0, anterior = 0, inicio = 0, disparou = false;
    let centro = { x: 0, y: 0 };

    const ajustar = () => {
      largura = canvas.clientWidth;
      altura = canvas.clientHeight;
      canvas.width = Math.round(largura * dpr);
      canvas.height = Math.round(altura * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const explodir = () => {
      disparou = true;
      ajustar();
      const capa = hero.querySelector(".capa-evento")?.getBoundingClientRect();
      const caixa = canvas.getBoundingClientRect();
      centro = capa
        ? { x: capa.left + capa.width / 2 - caixa.left, y: capa.top + capa.height / 2 - caixa.top }
        : { x: largura / 2, y: altura / 2 };
      const total = Math.max(40, Math.round(Math.min(380, (largura * altura) / 3000) * qualidade));
      particulas = Array.from({ length: total }, () => {
        const r = .8 + 3.4 * Math.random() ** 2.2; // muitos pequenos, poucos grandes
        const ang = Math.random() * Math.PI * 2;
        const alcance = Math.max(largura, altura) * .55 * (.12 + .88 * Math.random() ** .6);
        const vel = alcance * ARRASTO;
        return {
          x: centro.x, y: centro.y, vx: Math.cos(ang) * vel, vy: Math.sin(ang) * vel,
          r, alfa: .4 + .55 * Math.min(1, r / 2.2), idade: 0, vida: 1.8 + Math.random() * 1.6,
        };
      });
      inicio = anterior = performance.now();
      quadro = requestAnimationFrame(desenhar);
    };

    const desenhar = (agora: number) => {
      const dt = Math.min(.05, (agora - anterior) / 1000);
      anterior = agora;
      ctx.clearRect(0, 0, largura, altura);

      // Clarão breve no ponto da explosão
      const clarao = 1 - (agora - inicio) / 450;
      if (clarao > 0) {
        const raio = 30 + 140 * (1 - clarao);
        const g = ctx.createRadialGradient(centro.x, centro.y, 0, centro.x, centro.y, raio);
        g.addColorStop(0, `rgba(255,255,255,${.5 * clarao})`);
        g.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(centro.x, centro.y, raio, 0, Math.PI * 2);
        ctx.fill();
      }

      const freio = Math.exp(-ARRASTO * dt);
      let vivas = 0;
      for (const p of particulas) {
        if (p.idade >= p.vida) continue;
        vivas++;
        p.vx *= freio;
        p.vy *= freio;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.idade += dt;
        // Surge rápido e se apaga no fim da vida
        const alfa = p.alfa * Math.min(1, p.idade / .1) * Math.min(1, (p.vida - p.idade) / (p.vida * .55));
        if (p.r > 1.6) {
          const d = p.r * 4.4;
          ctx.globalAlpha = alfa;
          ctx.drawImage(halo, p.x - d / 2, p.y - d / 2, d, d);
          ctx.globalAlpha = 1;
        } else {
          ctx.fillStyle = `rgba(255,255,255,${alfa})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      if (vivas > 0 || clarao > 0) quadro = requestAnimationFrame(desenhar);
      else ctx.clearRect(0, 0, largura, altura);
    };

    const entrada = hero.querySelector(".entrada-evento");
    let obs: MutationObserver | undefined;
    if (entrada?.hasAttribute("data-capa-voando")) {
      explodir();
    } else if (entrada) {
      obs = new MutationObserver(() => {
        if (!disparou && entrada.hasAttribute("data-capa-voando")) { obs?.disconnect(); explodir(); }
      });
      obs.observe(entrada, { attributes: true, attributeFilter: ["data-capa-voando"] });
    }
    return () => {
      cancelAnimationFrame(quadro);
      obs?.disconnect();
    };
  }, []);

  return <canvas ref={tela} aria-hidden="true" className="pointer-events-none absolute inset-0 -z-[5] h-full w-full" />;
}
