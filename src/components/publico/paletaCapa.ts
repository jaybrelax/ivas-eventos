export type RGB = [number, number, number];
export type Paleta = [RGB, RGB, RGB];

// Mantém o matiz da capa, mas reserva luz suficiente para destacar o sol do vidro.
function tom(cor: RGB, sombra: number, luz: number): RGB {
  const min = Math.min(...cor);
  const escala = (luz - sombra) / Math.max(1, Math.max(...cor) - min);
  return cor.map(c => Math.round(sombra + (c - min) * escala)) as RGB;
}

function paleta(base: RGB, acento: RGB): Paleta {
  return [tom(base, 194, 255), tom(base, 100, 250), tom(acento, 80, 201)];
}

export function paletaInicial(hex?: string | null): Paleta {
  const valor = parseInt(hex?.slice(1) ?? "", 16);
  const cor: RGB = [valor >> 16, (valor >> 8) & 255, valor & 255];
  if (Math.max(...cor) - Math.min(...cor) < 6) return paleta([255, 175, 53], [201, 92, 240]);
  return paleta(cor, cor);
}

export function amostrarCapa(foto: HTMLImageElement, inicial: Paleta) {
  const lado = 32;
  const tela = document.createElement("canvas");
  tela.width = tela.height = lado;
  const ctx = tela.getContext("2d", { willReadFrequently: true });
  if (!ctx) return { cores: inicial };
  ctx.drawImage(foto, 0, 0, lado, lado);
  let pixels: Uint8ClampedArray;
  try {
    pixels = ctx.getImageData(0, 0, lado, lado).data;
  } catch {
    // A CDN pode permitir exibir a capa, mas bloquear a leitura de pixels.
    return { cores: inicial };
  }

  // Agrupa cores próximas e dá preferência a tons vivos com presença na imagem.
  const grupos = new Map<number, { cor: RGB; peso: number }>();
  for (let i = 0; i < pixels.length; i += 4) {
    const r = pixels[i], g = pixels[i+1], b = pixels[i+2];
    const croma = Math.max(r, g, b) - Math.min(r, g, b);
    if (pixels[i+3] < 128 || croma < 24) continue;
    const chave = (r >> 5) * 64 + (g >> 5) * 8 + (b >> 5);
    const grupo = grupos.get(chave) ?? { cor: [r, g, b] as RGB, peso: 0 };
    grupo.peso += croma;
    grupos.set(chave, grupo);
  }
  const tons = [...grupos.values()].sort((a, b) => b.peso - a.peso);
  const base = tons[0]?.cor;
  if (!base) return { cores: inicial, pixels, lado };
  const principal = tom(base, 0, 255);
  // Uma área menor (céu, folhagem) pode dar mais contraste que a segunda
  // cor mais frequente, que costuma ser apenas uma variação da primeira.
  let acento = base;
  let melhor = 0;
  for (const { cor, peso } of tons) {
    if (peso < tons[0].peso * .05) break;
    const diferenca = tom(cor, 0, 255).reduce((soma, c, i) => soma + (c - principal[i]) ** 2, 0);
    const nota = diferenca * Math.sqrt(peso);
    if (nota > melhor) {
      melhor = nota;
      acento = cor;
    }
  }
  return { cores: paleta(base, acento), pixels, lado };
}

export type Amostra = ReturnType<typeof amostrarCapa>;
