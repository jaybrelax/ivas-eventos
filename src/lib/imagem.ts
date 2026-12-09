/**
 * Limites e redução de imagens enviadas pelos formulários.
 *
 * As Functions da Vercel recusam corpos de requisição acima de 4,5 MB, seja qual for o
 * `bodySizeLimit` do next.config. Por isso as imagens são reduzidas no navegador antes do
 * envio e o servidor confere de novo os mesmos limites, mantendo cada envio abaixo de ~4 MB.
 */

import { ehPdf, pdfParaCanvas } from "./pdf-para-imagem";

const MB = 1024 * 1024;

/** Lado maior (px) e tamanho máximo do arquivo já reduzido, por uso. */
export const LIMITES_IMAGEM = {
  capa: { lado: 1600, maxBytes: 3.5 * MB },
  // As duas versões do hero podem ser enviadas no mesmo formulário (até 3,4 MB juntas).
  hero: { lado: 2200, maxBytes: 1.7 * MB },
  foto: { lado: 600, maxBytes: 2 * MB },
  // O formulário do Instituto pode mandar as duas logos juntas: 2 × 1,5 MB.
  logo: { lado: 1200, maxBytes: 1.5 * MB },
  comprovante: { lado: 1600, maxBytes: 3 * MB },
  // Fotos da Central do evento: nítidas em tela cheia, mas leves (cada uma vai num envio próprio)
  galeria: { lado: 1600, maxBytes: 1.2 * MB },
} as const;

export type UsoImagem = keyof typeof LIMITES_IMAGEM;

/** Maior arquivo aceito na escolha, antes da redução no navegador. */
export const ENTRADA_MAX = 25 * MB;

const RASTER = ["image/png", "image/jpeg", "image/webp"];

/** O comprovante também aceita PDF (convertido em imagem no navegador antes do envio). */
export const ACEITA_COMPROVANTE = "image/png,image/jpeg,image/webp,application/pdf";
export { ehPdf };

export function formatarMB(bytes: number) {
  return `${(bytes / MB).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} MB`;
}

/** Validação no servidor; devolve a mensagem de erro ou null. */
export function conferirImagem(arquivo: File, uso: UsoImagem): string | null {
  const svg = uso === "logo" && arquivo.type === "image/svg+xml";
  if (!svg && !RASTER.includes(arquivo.type)) return `A imagem precisa ser PNG, JPG ou WEBP${uso === "logo" ? " (ou SVG)" : ""}${uso === "comprovante" ? "; PDF é convertido ao anexar, tente de novo" : ""}.`;
  const max = LIMITES_IMAGEM[uso].maxBytes;
  if (arquivo.size > max) return `A imagem ficou com ${formatarMB(arquivo.size)}; o máximo é ${formatarMB(max)}.`;
  return null;
}

function paraBlob(canvas: HTMLCanvasElement, tipo: string, qualidade: number) {
  return new Promise<Blob>((ok, falha) =>
    canvas.toBlob((b) => (b ? ok(b) : falha(new Error("Não foi possível converter a imagem."))), tipo, qualidade),
  );
}

/**
 * Reduz a imagem no navegador (lado maior e peso) e converte para WEBP — ou JPEG/PNG se o
 * navegador não gerar WEBP. SVG passa intacto. Lança Error com mensagem para o usuário.
 */
export async function otimizarImagem(arquivo: File, uso: UsoImagem): Promise<File> {
  const { lado, maxBytes } = LIMITES_IMAGEM[uso];
  if (uso === "logo" && arquivo.type === "image/svg+xml") {
    if (arquivo.size > maxBytes) throw new Error(`O SVG pode ter no máximo ${formatarMB(maxBytes)}.`);
    return arquivo;
  }
  const pdf = uso === "comprovante" && ehPdf(arquivo);
  if (!pdf && !arquivo.type.startsWith("image/")) throw new Error(uso === "comprovante" ? "Escolha uma imagem (PNG, JPG, WEBP) ou um PDF." : "Escolha uma imagem PNG, JPG ou WEBP.");
  if (arquivo.size > ENTRADA_MAX) throw new Error(`${pdf ? "O PDF" : "A imagem"} pode ter no máximo ${formatarMB(ENTRADA_MAX)}.`);

  // PDF vira um canvas (páginas empilhadas) e segue o mesmo caminho da imagem
  let bmp: ImageBitmap | HTMLCanvasElement;
  if (pdf) {
    bmp = await pdfParaCanvas(arquivo);
  } else {
    try {
      bmp = await createImageBitmap(arquivo);
    } catch {
      throw new Error("Não foi possível ler a imagem. Use PNG, JPG ou WEBP.");
    }
  }
  try {
    // PDF (páginas empilhadas, bem altas): limita pela largura para o texto continuar legível
    const escala = pdf
      ? Math.min(1, 1240 / bmp.width, 4800 / bmp.height)
      : Math.min(1, lado / Math.max(bmp.width, bmp.height));
    // Já pequena e leve: manda como está.
    // Só WEBP já pequeno passa direto; PNG e JPEG são sempre convertidos (bem mais leves em WEBP).
    if (!pdf && escala === 1 && arquivo.size <= maxBytes && arquivo.type === "image/webp") return arquivo;

    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * escala);
    canvas.height = Math.round(bmp.height * escala);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Seu navegador não conseguiu processar a imagem.");
    // Logos mantêm a transparência; capas e fotos ganham fundo branco (caso caiam no JPEG).
    if (uso !== "logo") {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);

    for (const q of [0.82, 0.74, 0.66, 0.56]) {
      let blob = await paraBlob(canvas, "image/webp", q);
      if (blob.type !== "image/webp") blob = await paraBlob(canvas, uso === "logo" ? "image/png" : "image/jpeg", q);
      if (blob.size <= maxBytes) {
        const ext = blob.type.split("/")[1].replace("jpeg", "jpg");
        const nome = `${arquivo.name.replace(/\.[^.]*$/, "") || "imagem"}.${ext}`;
        return new File([blob], nome, { type: blob.type, lastModified: Date.now() });
      }
    }
    throw new Error(`Não foi possível deixar a imagem abaixo de ${formatarMB(maxBytes)}. Tente outra.`);
  } finally {
    if (!pdf) (bmp as ImageBitmap).close();
  }
}

/** Coloca o arquivo (ou nenhum) no `<input type="file">`, para seguir no envio do formulário. */
export function colocarNoInput(input: HTMLInputElement, arquivo: File | null) {
  const dt = new DataTransfer();
  if (arquivo) dt.items.add(arquivo);
  input.files = dt.files;
}
