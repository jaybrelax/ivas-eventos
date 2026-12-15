import type { Paleta } from "./paletaCapa";

// Geometria e tempos da versão independente em public/sol-ivas.html.
// Coordenadas originais do SVG (viewBox 0 -5 150 150).
const curva = `M37.254 91.191
  C37.359 91.191 37.414 91.086 37.387 91.004
  C37.145 89.902 36.902 88.828 36.66 87.754
  C34.512 77.926 36.125 70.41 39.59 64.152
  C51.43 42.836 75.059 36.309 92.938 49.359
  C104.566 58.598 105.773 75.484 99.113 86.52
  C92.617 97.234 78.574 102.254 66.223 96.426
  C57.496 92.32 55.859 85.176 57.66 80.211
  C60.934 71.215 70.277 72.102 74.762 75.242
  C86.953 83.781 100.887 66.246 87.813 56.77
  C75.004 47.508 59.297 52.957 51.027 63.805
  C46.086 70.301 44.07 79.406 45.766 87.863
  C47.91 98.547 55.672 106.926 67.027 110.039
  C78.387 113.156 93.582 110.523 112.109 99.141
  L119.172 66.891
  C119.656 64.879 119.199 62.758 117.91 61.145
  L96.941 34.941
  C95.68 33.355 93.77 32.445 91.73 32.445
  L58.383 32.363
  C56.316 32.363 54.355 33.305 53.094 34.941
  L32.445 61.469
  C31.184 63.078 30.754 65.176 31.238 67.16
  L37.063 91.059
  C37.09 91.137 37.172 91.191 37.254 91.191Z`;
const rays = [
  [{x: 47.563, y: 132.836}, {x: 42.434, y: 111.73}, {x: 67.672, y: 122.93}],
  [{x: 104.109, y: 131.52}, {x: 83.918, y: 122.578}, {x: 109.156, y: 110.121}],
  [{x: 139.254, y: 87.594}, {x: 119.199, y: 97.473}, {x: 125.59, y: 70.492}],
  [{x: 127.469, y: 32.523}, {x: 122.125, y: 55.16}, {x: 104, y: 32.469}],
  [{x: 74.949, y: 7.18}, {x: 89.637, y: 25.543}, {x: 60.719, y: 25.461}],
  [{x: 23.047, y: 32.258}, {x: 46.676, y: 32.309}, {x: 28.688, y: 55.426}],
  [{x: 10.484, y: 90.063}, {x: 25.383, y: 70.918}, {x: 32.418, y: 99.785}],
];

type Point = { x: number; y: number };
const TAU = Math.PI * 2, cx = 75, cy = 70;
const {sin, cos, PI} = Math;
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (t: number) => Math.max(0, Math.min(1, t));
const progress = (t: number, a: number, b: number) => clamp((t - a) / (b - a));
export function smooth(t: number, a: number, b: number) {
  const u = progress(t, a, b);
  return u * u * (3 - 2 * u);
}
const out = (t: number) => 1 - (1 - t) ** 3;
const duracaoFormacao = 2.48;

function triangle([tip, b, c]: Point[]) {
  const p = new Path2D();
  p.moveTo(tip.x, tip.y);
  p.lineTo(b.x, b.y);
  p.lineTo(c.x, c.y);
  p.closePath();
  return p;
}

// Amostrar um segmento por vez evita recalcular o comprimento de toda
// a espiral a cada consulta. O contorno acima usa M, C e L absolutos.
function amostrarEspiral() {
  const [move, ...parts] = curva.match(/[MCL][^MCLZ]+/g)!;
  let origin = move, length = 0;
  const segments = parts.map(part => {
    const curve = document.createElementNS("http://www.w3.org/2000/svg", "path");
    curve.setAttribute('d', origin + part);
    origin = 'M' + part.slice(1).trim().split(/\s+/).slice(-2).join(' ');
    const start = length;
    length += curve.getTotalLength();
    return {curve, start, end:length};
  });
  function pointAt(distance: number) {
    const segment = segments.find(s => s.end >= distance) || segments.at(-1)!;
    return segment.curve.getPointAtLength(distance - segment.start);
  }

  // Pares de distâncias ao longo da borda interna e externa da espiral.
  // Cada seção transversal é medida uma vez, da cabeça arredondada até a ponta fina.
  const pairs = [[229,229], [219,239], [211,247], [204,259], [197,277],
    [190,295], [184,309], [177,325], [169,345], [158,357], [146,377],
    [135,394], [120,418], [110,430], [99,451], [88,469], [70,490],
    [55,509], [40,530], [26,549], [14,562], [0,length]];
  const sections = [];
  for (let i = 1; i < pairs.length; i++) {
    const [a,b] = pairs[i-1], [c,d] = pairs[i];
    const count = Math.round(a - c + d - b);
    for (let j = 0; j < count; j++) {
      const p = pointAt(mix(a, c, j / count));
      const q = pointAt(mix(b, d, j / count));
      sections.push({x:(p.x+q.x)/2, y:(p.y+q.y)/2, dx:(q.x-p.x)/2, dy:(q.y-p.y)/2});
    }
  }
  sections.push({x:37.254, y:91.191, dx:0, dy:0});
  return sections;
}


// Deslocamento contínuo, inclusive quando a foto demora a carregar.
function gradiente(ctx: CanvasRenderingContext2D, t: number, cores: Paleta) {
  const onda = Math.sin(t * 1.35 - 1.7);
  const g = ctx.createLinearGradient(113 + 8 * onda, 25, 34, 120 + 8 * onda);
  g.addColorStop(0, `rgb(${cores[0]})`);
  g.addColorStop(.46 + .12 * onda, `rgb(${cores[1]})`);
  g.addColorStop(1, `rgb(${cores[2]})`);
  return g;
}

function configurarEscala(ctx: CanvasRenderingContext2D) {
  const escala = ctx.canvas.width * .58 / 150;
  ctx.setTransform(escala, 0, 0, escala, ctx.canvas.width/2 - cx*escala, ctx.canvas.height/2 - cy*escala);
}

// A máscara pequena é calculada em memória, sem ler o canvas animado da GPU.
export function mascaraSol(lado: number) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = lado;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Canvas 2D indisponível");
  configurarEscala(ctx);
  ctx.fill(new Path2D(curva));
  for (const ray of rays) ctx.fill(triangle(ray));
  return ctx.getImageData(0, 0, lado, lado).data;
}

export function criarSol(ctx: CanvasRenderingContext2D) {
  const shape = new Path2D(curva);
  const sections = amostrarEspiral();
  const last = sections.length - 1;
  const polygons = rays.map(triangle);
  configurarEscala(ctx);
  let paint: CanvasGradient;
  let luz: string;

  function fillSun() {
    ctx.fill(shape);
    for (const ray of polygons) ctx.fill(ray);
  }

  function dot(x: number, y: number, radius: number, fill: string | CanvasGradient, opacity = 1) {
    if (opacity <= 0 || radius <= 0) return;
    ctx.globalAlpha = clamp(opacity);
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, TAU);
    ctx.fill();
  }

  function glow(x: number, y: number, r: number, color: string, opacity: number) {
    if (opacity <= 0 || r <= 0) return;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(.22, color + '82');
    g.addColorStop(.55, color + '27');
    g.addColorStop(1, color + '00');
    dot(x, y, r, g, opacity);
  }

  function spark(x: number, y: number, strength: number) {
    glow(x, y, 19, luz, .54 * strength);
    glow(x, y, 5.5, '#ffffff', .96 * strength);
    dot(x, y, 1.12 * strength, '#ffffff', strength);
  }

  function weave(t: number) {
    const travel = smooth(t, .18, 2.48);
    const head = Math.round(travel * last);
    const open = smooth(t, .32, 1.28);
    const tail = Math.round(100 * (1 - smooth(t, 2, 2.65)));
    const light = 1 - smooth(t, 2.21, 2.73);
    if (t > 2.65) {
      ctx.fillStyle = paint;
      ctx.fill(shape);
      return;
    }

    // A fita ganha espessura atrás da centelha. Os fios convergem na frente dela.
    if (open > 0) {
      ctx.beginPath();
      for (const side of [-1, 1]) {
        for (let j = 0; j <= head; j++) {
          const i = side < 0 ? j : head - j;
          const s = sections[i];
          const w = side * open * (tail ? smooth(head - i, tail * .14, tail) : 1);
          ctx.lineTo(s.x + s.dx * w, s.y + s.dy * w);
        }
      }
      ctx.fillStyle = paint;
      ctx.fill();
    }

    ctx.globalCompositeOperation = 'lighter';
    const intensity = light * smooth(t, .34, .5);
    for (let n = -12; n <= 12; n++) {
      const k = n / 12;
      ctx.strokeStyle = n % 6 === 0 ? '#ffffff' : paint;
      ctx.lineWidth = n === 0 ? .42 : .17;
      ctx.beginPath();
      // Suaviza o fim de cada fio onde a fita já ganhou sua cor.
      const fade = tail * .65;
      for (let d = 0; d <= Math.min(head, fade + 92); d += 2) {
        const i = head - d, s = sections[i];
        const w = smooth(d, 0, 48) * (k + .23 * sin(i * .044 + t * 5 + k * 3) * (1 - k*k));
        const x = s.x + w*s.dx, y = s.y + w*s.dy;
        ctx.lineTo(x, y);
        if (d + 2 > head || (d >= fade && d % 8 === 0)) {
          ctx.globalAlpha = intensity * (.22 + .32 * Math.abs(k)) * (1 - smooth(d, fade, fade + 90));
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(x, y);
        }
      }
    }
    const lead = sections[head];
    const warmth = smooth(t, 0, .26) * light;
    const x = mix(cx, lead.x, smooth(t, .06, .4));
    const y = mix(cy, lead.y, smooth(t, .06, .4)) - 4 * sin(PI * smooth(t, .06, .4));
    spark(x, y, warmth * (1 + .58 * Math.exp(-120 * (t-.26)**2)));
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }

  function fan(t: number, points: Point[], index: number) {
    const p = progress(t, .94 + index * .18, 1.86 + index * .18);
    if (!p) return;
    if (p === 1) {
      ctx.fillStyle = paint;
      ctx.fill(polygons[index]);
      return;
    }
    const [tip, a, b] = points;
    const bx = (a.x + b.x) / 2, by = (a.y + b.y) / 2;
    const angle = -.54 * (1 - out(p));
    const spread = out(p) + .105 * sin(PI * p) ** 4;
    const width = smooth(p, .03, .78);
    const height = out(p) + .15 * sin(PI * p) ** 4;
    const transform = (x: number, y: number) => ({
      x:cx + (x-cx)*cos(angle) - (y-cy)*sin(angle),
      y:cy + (x-cx)*sin(angle) + (y-cy)*cos(angle)
    });
    const x = mix(cx + .74*(bx-cx), bx, spread);
    const y = mix(cy + .74*(by-cy), by, spread);
    const apex = transform(x + (tip.x-bx)*height, y + (tip.y-by)*height);
    const poly = triangle([apex, transform(x + (a.x-bx)*width, y + (a.y-by)*width),
      transform(x + (b.x-bx)*width, y + (b.y-by)*width)]);
    ctx.fillStyle = paint;
    ctx.globalAlpha = smooth(p, .04, .55);
    ctx.fill(poly);
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineWidth = .35;
    ctx.strokeStyle = '#ffffff';
    ctx.globalAlpha = sin(PI * p) ** 2 * .68;
    ctx.stroke(poly);
    spark(apex.x, apex.y, sin(PI * p) ** 2 * .86);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }

  // A luz parte do miolo e termina nas sete pontas.
  function corona(t: number) {
    const u = smooth(t, 2.24, 3.78);
    if (u <= 0 || u >= 1) return;
    const r = 92 * (1 - (1-u)**2);
    const shine = ctx.createRadialGradient(cx, cy, Math.max(0,r-24), cx, cy, r+12);
    shine.addColorStop(0, '#ffffff00');
    shine.addColorStop(.67, '#ffffff');
    shine.addColorStop(1, '#ffffff00');
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = shine;
    ctx.globalAlpha = .2 * sin(PI*u);
    fillSun();
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  return (t: number, cores: Paleta, dispersao = 0) => {
    paint = gradiente(ctx, t, cores);
    luz = "#" + cores[0].map(c => c.toString(16).padStart(2, "0")).join("");
    ctx.clearRect(-75, -80, 300, 300);
    // O brilho continua a percorrer as pontas quando o centro já se desfaz.
    const tempo = 3.4 * t / duracaoFormacao;
    if (t >= duracaoFormacao) {
      ctx.fillStyle = paint;
      fillSun();
    } else {
      weave(tempo);
      rays.forEach((ray, i) => fan(tempo, ray, i));
    }
    corona(tempo);
    if (dispersao > 0) {
      const r = 2 + 104 * smooth(dispersao, 0, .72);
      const onda = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
      onda.addColorStop(Math.max(0, 1 - 32 / r), "#000");
      onda.addColorStop(1, "#0000");
      ctx.globalCompositeOperation = "destination-out";
      ctx.fillStyle = onda;
      ctx.fillRect(0, -5, 150, 150);
      ctx.globalCompositeOperation = "source-over";
    }
  };
}
