"use client";

import { useEffect, useRef, useState } from "react";
import { Music, VolumeX } from "lucide-react";

/**
 * Efeito natalino temporário da página pública de um ritual: neve caindo atrás da capa
 * e "Noite Feliz" (Franz Gruber, 1818, domínio público) tocada por uma caixinha de música
 * sintetizada no navegador (Web Audio), sem arquivo de áudio.
 * Os navegadores só liberam som depois de um toque/clique: a música começa na primeira
 * interação com a página, e o botão flutuante liga/desliga (preferência salva no aparelho).
 */
export function NeveNatal() {
  const tela = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = tela.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    type Floco = { x: number; y: number; vx: number; vy: number; r: number; v: number; fase: number; giro: number; alfa: number; idade: number };
    let flocos: Floco[] = [];
    let largura = 0, altura = 0, quadro = 0, anterior = performance.now();
    // Orçamento pelo aparelho: núcleos, memória e economia de dados. Celular fraco começa com menos
    // flocos e menos resolução; durante a animação, a quantidade cai se os quadros ficarem lentos.
    const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
    const nucleos = nav.hardwareConcurrency || 4;
    const memoria = nav.deviceMemory ?? 4;
    let qualidade = nucleos <= 2 || memoria <= 2 ? .3 : nucleos <= 4 || memoria <= 4 ? .55 : 1;
    if (nav.connection?.saveData) qualidade = Math.min(qualidade, .4);
    const dpr = Math.min(qualidade < 1 ? 1.5 : 2, window.devicePixelRatio || 1);
    // Halo pronto numa imagem pequena: desenhar a imagem é bem mais leve que um degradê por floco
    const halo = document.createElement("canvas");
    halo.width = halo.height = 32;
    const hctx = halo.getContext("2d")!;
    const hg = hctx.createRadialGradient(16, 16, 0, 16, 16, 16);
    hg.addColorStop(0, "rgba(255,255,255,1)");
    hg.addColorStop(.45, "rgba(255,255,255,.55)");
    hg.addColorStop(1, "rgba(255,255,255,0)");
    hctx.fillStyle = hg;
    hctx.fillRect(0, 0, 32, 32);
    // Medição de desempenho: média do tempo de quadro a cada ~1 s
    let somaQuadros = 0, nQuadros = 0;
    const inicio = performance.now();
    const ATRASO = 2600; // ms até a explosão
    const ARRASTO = 1.8; // freio do ar após a explosão (1/s)
    let explosao: { x: number; y: number; t: number } | null = null;

    const base = (): Omit<Floco, "x" | "y" | "vx" | "vy" | "idade"> => {
      const r = .8 + 3.4 * Math.random() ** 2.2; // muitos pequenos, poucos grandes (perto)
      return {
        r,
        v: 14 + r * 15 + Math.random() * 10, // px/s: os maiores caem mais rápido
        fase: Math.random() * Math.PI * 2,
        giro: .4 + Math.random() * .9,
        alfa: .35 + .55 * Math.min(1, r / 2.2),
      };
    };
    // Floco que entra pelo topo, já em queda normal
    const doTopo = (): Floco => {
      const b = base();
      return { ...b, x: Math.random() * largura, y: -b.r * 4, vx: 0, vy: b.v, idade: 99 };
    };
    // Floco lançado do centro: direção aleatória e força suficiente para cobrir o fundo todo
    const lancado = (cx: number, cy: number): Floco => {
      const b = base();
      const ang = Math.random() * Math.PI * 2;
      const alcance = Math.max(largura, altura) * .62 * (.12 + .88 * Math.random() ** .6);
      const vel = alcance * ARRASTO;
      return { ...b, x: cx, y: cy, vx: Math.cos(ang) * vel, vy: Math.sin(ang) * vel, idade: 0 };
    };

    const explodir = () => {
      // O centro da explosão é o centro da capa; sem capa, o centro do fundo.
      const capa = canvas.parentElement?.querySelector(".capa-evento")?.getBoundingClientRect();
      const tela = canvas.getBoundingClientRect();
      const cx = capa ? capa.left + capa.width / 2 - tela.left : largura / 2;
      const cy = capa ? capa.top + capa.height / 2 - tela.top : altura / 2;
      const total = Math.max(40, Math.round(Math.min(380, (largura * altura) / 3000) * qualidade));
      flocos = Array.from({ length: total }, () => lancado(cx, cy));
      explosao = { x: cx, y: cy, t: performance.now() };
    };

    const ajustar = () => {
      largura = canvas.clientWidth;
      altura = canvas.clientHeight;
      canvas.width = Math.round(largura * dpr);
      canvas.height = Math.round(altura * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const desenhar = (agora: number) => {
      const dt = Math.min(.05, (agora - anterior) / 1000);
      if (explosao && agora - explosao.t > 600) {
        somaQuadros += agora - anterior;
        if (++nQuadros >= 60) {
          // Abaixo de ~45 fps: corta 30% dos flocos (mínimo 40) até estabilizar
          if (somaQuadros / nQuadros > 22 && flocos.length > 40) {
            flocos.length = Math.max(40, Math.round(flocos.length * .7));
          }
          somaQuadros = nQuadros = 0;
        }
      }
      anterior = agora;
      ctx.clearRect(0, 0, largura, altura);
      if (!explosao) {
        if (agora - inicio < ATRASO) { quadro = requestAnimationFrame(desenhar); return; }
        explodir();
      }
      // Clarão breve no ponto da explosão
      const clarao = 1 - (agora - explosao!.t) / 450;
      if (clarao > 0) {
        const raio = 30 + 140 * (1 - clarao);
        const g = ctx.createRadialGradient(explosao!.x, explosao!.y, 0, explosao!.x, explosao!.y, raio);
        g.addColorStop(0, `rgba(255,255,255,${.5 * clarao})`);
        g.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(explosao!.x, explosao!.y, raio, 0, Math.PI * 2);
        ctx.fill();
      }
      const freio = Math.exp(-ARRASTO * dt);
      for (let i = 0; i < flocos.length; i++) {
        const f = flocos[i];
        // A velocidade da explosão se dissipa e cada floco converge para a queda própria
        f.vx *= freio;
        f.vy = f.v + (f.vy - f.v) * freio;
        f.x += f.vx * dt;
        f.y += f.vy * dt;
        f.idade += dt;
        f.fase += f.giro * dt;
        const calma = Math.min(1, f.idade / 1.6); // o balanço lateral só entra quando o floco desacelera
        const x = f.x + Math.sin(f.fase) * (6 + f.r * 4) * calma;
        if (f.y - f.r > altura || f.x < -60 || f.x > largura + 60) { flocos[i] = doTopo(); continue; }
        const alfa = f.alfa * Math.min(1, f.idade / .12);
        if (f.r > 1.6) {
          // Flocos grandes com halo suave, como fora de foco
          const d = f.r * 4.4;
          ctx.globalAlpha = alfa;
          ctx.drawImage(halo, x - d / 2, f.y - d / 2, d, d);
          ctx.globalAlpha = 1;
          continue;
        } else {
          ctx.fillStyle = `rgba(255,255,255,${alfa})`;
          ctx.beginPath();
          ctx.arc(x, f.y, f.r, 0, Math.PI * 2);
        }
        ctx.fill();
      }
      quadro = requestAnimationFrame(desenhar);
    };

    const visibilidade = () => {
      cancelAnimationFrame(quadro);
      if (!document.hidden) { anterior = performance.now(); quadro = requestAnimationFrame(desenhar); }
    };

    ajustar();
    const obs = new ResizeObserver(ajustar);
    obs.observe(canvas);
    document.addEventListener("visibilitychange", visibilidade);
    quadro = requestAnimationFrame(desenhar);
    return () => {
      cancelAnimationFrame(quadro);
      obs.disconnect();
      document.removeEventListener("visibilitychange", visibilidade);
    };
  }, []);

  return <canvas ref={tela} aria-hidden="true" className="pointer-events-none absolute inset-0 -z-[5] h-full w-full" />;
}

// ── Música ────────────────────────────────────────────────────────────────────────────────────
const NOTA: Record<string, number> = {
  C3: 48, D3: 50, E3: 52, F3: 53, G2: 43, G3: 55, A3: 57, B3: 59,
  C4: 60, D4: 62, E4: 64, F4: 65, G4: 67, A4: 69, B4: 71, C5: 72, D5: 74, E5: 76, F5: 77,
};
const hz = (n: string) => 440 * 2 ** ((NOTA[n] - 69) / 12);

// "Noite Feliz" em 6/8: [nota, duração em colcheias] por compasso, e o baixo de cada compasso.
const MELODIA: [string, number][][] = [
  [["G4", 3], ["A4", 1], ["G4", 2]], [["E4", 6]], [["G4", 3], ["A4", 1], ["G4", 2]], [["E4", 6]],
  [["D5", 4], ["D5", 2]], [["B4", 6]], [["C5", 4], ["C5", 2]], [["G4", 6]],
  [["A4", 4], ["A4", 2]], [["C5", 3], ["B4", 1], ["A4", 2]], [["G4", 3], ["A4", 1], ["G4", 2]], [["E4", 6]],
  [["A4", 4], ["A4", 2]], [["C5", 3], ["B4", 1], ["A4", 2]], [["G4", 3], ["A4", 1], ["G4", 2]], [["E4", 6]],
  [["D5", 4], ["D5", 2]], [["F5", 3], ["D5", 1], ["B4", 2]], [["C5", 6]], [["E5", 6]],
  [["C5", 2], ["G4", 2], ["E4", 2]], [["G4", 3], ["F4", 1], ["D4", 2]], [["C4", 6]], [],
];
const BAIXO = ["C3", "C3", "C3", "C3", "G2", "G2", "C3", "C3", "F3", "F3", "C3", "C3",
  "F3", "F3", "C3", "C3", "G2", "G2", "C3", "C3", "C3", "G2", "C3", "C3"];
const COLCHEIA = .3; // segundos
const COMPASSO = 6 * COLCHEIA;
const DURACAO = MELODIA.length * COMPASSO;

function criarCaixinha() {
  const ctx = new AudioContext();
  const mestre = ctx.createGain();
  mestre.gain.value = 0;
  // Reverberação curta gerada por ruído com decaimento (sala pequena e quente)
  const reverb = ctx.createConvolver();
  const tam = Math.round(ctx.sampleRate * 2.4);
  const ir = ctx.createBuffer(2, tam, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = ir.getChannelData(c);
    for (let i = 0; i < tam; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / tam) ** 3;
  }
  reverb.buffer = ir;
  const molhado = ctx.createGain();
  molhado.gain.value = .35;
  mestre.connect(ctx.destination);
  mestre.connect(reverb).connect(molhado).connect(ctx.destination);

  const tocar = (freq: number, t: number, dur: number, vol: number, sino: boolean) => {
    const env = ctx.createGain();
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(vol, t + .008);
    env.gain.exponentialRampToValueAtTime(.0008, t + dur);
    env.connect(mestre);
    // Fundamental + harmônicos inarmônicos leves (timbre de lâmina de caixinha de música)
    const parciais = sino ? [[1, 1], [2, .28], [3.01, .12], [4.2, .05]] : [[1, 1], [2, .15]];
    for (const [mult, ganho] of parciais) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = mult === 1 ? "triangle" : "sine";
      osc.frequency.value = freq * mult;
      g.gain.value = ganho;
      osc.connect(g).connect(env);
      osc.start(t);
      osc.stop(t + dur + .05);
    }
  };

  let fim = 0;
  const agendar = (inicio: number) => {
    MELODIA.forEach((compasso, i) => {
      const t0 = inicio + i * COMPASSO;
      tocar(hz(BAIXO[i]), t0, COMPASSO * 1.1, .16, false);
      tocar(hz(BAIXO[i]) * 1.5, t0 + 3 * COLCHEIA, COMPASSO * .6, .06, false); // quinta no tempo fraco
      let pos = 0;
      for (const [n, d] of compasso) {
        tocar(hz(n) * 2, t0 + pos * COLCHEIA, Math.max(1.4, d * COLCHEIA * 1.6), .2, true);
        pos += d;
      }
    });
    fim = inicio + DURACAO + 1.5; // pausa curta antes de repetir
  };

  let timer = 0;
  const ciclo = () => {
    if (ctx.currentTime > fim - 3) agendar(Math.max(ctx.currentTime + .1, fim));
    timer = window.setTimeout(ciclo, 1000);
  };

  return {
    async ligar() {
      await ctx.resume();
      if (!fim) agendar(ctx.currentTime + .15);
      mestre.gain.cancelScheduledValues(ctx.currentTime);
      mestre.gain.setTargetAtTime(.55, ctx.currentTime, .4); // entra em fade
      clearTimeout(timer);
      ciclo();
    },
    desligar() {
      mestre.gain.cancelScheduledValues(ctx.currentTime);
      mestre.gain.setTargetAtTime(0, ctx.currentTime, .15);
    },
    fechar() { clearTimeout(timer); ctx.close(); },
  };
}

const CHAVE = "ivas-musica-natal";

export function MusicaNatal() {
  const caixinha = useRef<ReturnType<typeof criarCaixinha> | null>(null);
  const [tocando, setTocando] = useState(false);

  useEffect(() => {
    if (localStorage.getItem(CHAVE) === "off") return;
    // Som só é liberado após um gesto do usuário: começa no primeiro toque/clique/tecla.
    const iniciar = (e: Event) => {
      if ((e.target as HTMLElement | null)?.closest?.("[data-botao-musica]")) return; // o botão cuida de si
      tirar();
      caixinha.current ??= criarCaixinha();
      caixinha.current.ligar().then(() => setTocando(true)).catch(() => {});
    };
    const eventos = ["pointerdown", "keydown", "touchstart"] as const;
    const tirar = () => eventos.forEach((n) => window.removeEventListener(n, iniciar));
    eventos.forEach((n) => window.addEventListener(n, iniciar, { passive: true }));
    // Tenta tocar já ao abrir a página. O navegador permite quando a pessoa já interagiu com o
    // site (ex.: veio da agenda por um clique); se bloquear, o primeiro gesto acima libera o som.
    caixinha.current ??= criarCaixinha();
    caixinha.current.ligar().then(() => { tirar(); setTocando(true); }).catch(() => {});
    return tirar;
  }, []);

  useEffect(() => () => {
    caixinha.current?.fechar();
    caixinha.current = null;
  }, []);

  const alternar = () => {
    if (tocando) {
      caixinha.current?.desligar();
      localStorage.setItem(CHAVE, "off");
      setTocando(false);
    } else {
      caixinha.current ??= criarCaixinha();
      localStorage.removeItem(CHAVE);
      caixinha.current.ligar().then(() => setTocando(true)).catch(() => {});
    }
  };

  return (
    <button
      type="button"
      data-botao-musica
      onClick={alternar}
      aria-pressed={tocando}
      aria-label={tocando ? "Desligar música de Natal" : "Tocar música de Natal"}
      title={tocando ? "Desligar música" : "Tocar música de Natal"}
      className="absolute right-3 bottom-3 z-20 inline-flex size-11 sm:right-4 sm:bottom-4 sm:size-12 items-center justify-center rounded-full bg-[#21192e]/60 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_10px_28px_rgba(0,0,0,0.35)] ring-1 ring-white/25 backdrop-blur-xl transition hover:scale-105 active:scale-95"
    >
      {tocando ? <Music size={20} className="animate-pulse" /> : <VolumeX size={20} />}
    </button>
  );
}
