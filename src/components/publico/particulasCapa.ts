import type { Amostra } from "./paletaCapa";
import { mascaraSol, mix, smooth } from "./formacaoSol";

// Apenas o sol vetorial é lido. A foto pode vir de outro domínio sem CORS.
function pontosDoSol(lado: number) {
  const pixels = mascaraSol(lado);
  const pontos = [];
  for (let i = 0; i < lado * lado; i++) {
    if (pixels[i * 4 + 3] < 128) continue;
    const x = (i % lado + .5) / lado - .5;
    const y = (Math.floor(i / lado) + .5) / lado - .5;
    pontos.push({ angulo: Math.atan2(y, x), raio: Math.hypot(x, y) });
  }
  return pontos.sort((a, b) => a.angulo - b.angulo);
}

// Cada ponto se solta no instante em que a onda de luz cruza sua origem.
export function criarParticulas(camada: HTMLCanvasElement, foto: HTMLImageElement, largura: number, amostra: Amostra) {
  const colunas = largura < 380 || navigator.hardwareConcurrency <= 4 ? 23 : 30;
  const lado = Math.round(largura * Math.min(1.5, window.devicePixelRatio));
  camada.width = camada.height = lado;
  const ctx = camada.getContext("2d");
  if (!ctx) return () => {};

  const maior = Math.max(foto.naturalWidth, foto.naturalHeight);
  const origens = pontosDoSol(colunas * 4);
  const { cores, pixels, lado: n } = amostra;
  const pontos = Array.from({ length: colunas ** 2 }, (_, i) => {
    // Pequenas variações desfazem a grade regular no momento do pouso.
    const u = (i % colunas + Math.random()) / colunas;
    const v = (Math.floor(i / colunas) + Math.random()) / colunas;
    const dx = (u - .5) * foto.naturalWidth / maior;
    const dy = (v - .5) * foto.naturalHeight / maior;
    const cor = cores[i % 3];
    const j = n ? 4 * (Math.floor(v * n) * n + Math.floor(u * n)) : 0;
    const tinta = pixels ? cor.map((c, k) => Math.round(mix(pixels[j + k], c, .34))) : cor;
    return {
      angulo: Math.atan2(dy, dx), raio: Math.hypot(dx, dy),
      tinta: `rgb(${tinta})`, tamanho: lado * (.001 + .0035 * Math.random() ** 2),
      desvio: Math.random(), giro: .38 + .64 * Math.random(),
    };
  }).sort((a, b) => a.angulo - b.angulo);

  return (p: number) => {
    ctx.clearRect(0, 0, lado, lado);
    for (let i = 0; i < pontos.length; i++) {
      const ponto = pontos[i];
      const origem = origens[Math.floor(i * origens.length / pontos.length)];
      const inicio = .055 + origem.raio * 1.55 + ponto.desvio * .085;
      const fim = .72 + .16 * ponto.raio + .15 * ponto.desvio;
      if (p <= inicio || p >= fim) continue;
      const voo = smooth(p, inicio, fim);
      const arco = Math.sin(voo * Math.PI);
      const angulo = mix(origem.angulo, ponto.angulo, voo) - ponto.giro * arco;
      const raio = lado * (mix(origem.raio, ponto.raio, voo) + .06 * arco);
      const x = lado / 2 + raio * Math.cos(angulo);
      const y = lado / 2 + raio * Math.sin(angulo);
      ctx.globalAlpha = smooth(p, inicio, inicio + .09) * (1 - smooth(p, fim - .28, fim));
      ctx.fillStyle = ponto.tinta;
      ctx.beginPath();
      ctx.arc(x, y, ponto.tamanho * (1 + .3 * arco), 0, Math.PI * 2);
      ctx.fill();
    }
  };
}
