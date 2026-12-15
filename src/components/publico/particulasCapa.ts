import { mascaraSol, mix, smooth } from "./formacaoSol";

function superficie(lado: number) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = lado;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D indisponível");
  return ctx;
}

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

export const duracaoParticulas = 1.55;

export function trajetorias(colunas: number) {
  const origens = pontosDoSol(colunas * 4);
  // Aproximar os ângulos de partida e chegada mantém o desenho da espiral no voo.
  return Array.from({ length: colunas ** 2 }, (_, i) => {
    const x = i % colunas, y = Math.floor(i / colunas);
    const dx = (x + .5) / colunas - .5, dy = (y + .5) / colunas - .5;
    return { x, y, angulo: Math.atan2(dy, dx), raio: Math.hypot(dx, dy) };
  }).sort((a, b) => a.angulo - b.angulo).map((p, i) => {
    const origem = origens[Math.floor(i * origens.length / (colunas ** 2))];
    const inicio = .23 * origem.raio + .22 * Math.random();
    return {
      ...p, origem, inicio,
      chegada: inicio + .42 + .67 * p.raio + .12 * Math.random(),
      curva: .45 + .55 * Math.random(),
      tamanho: .15 + .23 * Math.random(),
    };
  });
}

export function criarParticulas(
  ctx: CanvasRenderingContext2D, foto: HTMLImageElement,
  colunas: number, pontos: ReturnType<typeof trajetorias>,
) {
  const lado = ctx.canvas.width;
  const bloco = lado / colunas;
  const sol = superficie(lado);
  sol.drawImage(ctx.canvas, 0, 0);

  // Mesmo recorte central do object-cover. Um pixel por destino dá a cor
  // durante o voo. Ao pousar, cada ponto revela seu pedaço da foto nítida.
  const recorte = Math.min(foto.naturalWidth, foto.naturalHeight);
  const imagem = superficie(lado);
  imagem.drawImage(foto, (foto.naturalWidth - recorte) / 2, (foto.naturalHeight - recorte) / 2,
    recorte, recorte, 0, 0, lado, lado);
  const cores = superficie(colunas);
  cores.imageSmoothingQuality = "high";
  cores.drawImage(imagem.canvas, 0, 0, colunas, colunas);

  ctx.resetTransform();
  ctx.imageSmoothingEnabled = false;
  return (t: number) => {
    ctx.clearRect(0, 0, lado, lado);
    if (t < .38) {
      ctx.globalAlpha = 1 - smooth(t, .025, .38);
      ctx.drawImage(sol.canvas, 0, 0);
      ctx.globalAlpha = 1;
    }
    for (const p of pontos) {
      if (t < p.inicio) continue;
      const x = p.x * bloco, y = p.y * bloco;
      const pouso = smooth(t, p.chegada - .09, p.chegada + .13);
      if (pouso === 1) {
        ctx.drawImage(imagem.canvas, x, y, bloco, bloco, x, y, bloco, bloco);
        continue;
      }
      const voo = smooth(t, p.inicio, p.chegada);
      const arco = Math.sin(voo * Math.PI);
      const angulo = mix(p.origem.angulo, p.angulo, voo) + p.curva * arco;
      const r = lado * (mix(p.origem.raio, p.raio, voo) + .085 * arco);
      const tamanho = mix(bloco * p.tamanho * (1 - .4 * arco), bloco, pouso);
      const px = (lado - tamanho) / 2 + r * Math.cos(angulo);
      const py = (lado - tamanho) / 2 + r * Math.sin(angulo);
      ctx.drawImage(cores.canvas, p.x, p.y, 1, 1, px, py, tamanho, tamanho);
    }
  };
}
