/**
 * PDF -> canvas, no navegador (pdf.js). Usado para o comprovante: o PDF vira imagem antes do envio,
 * e a imagem passa pela mesma redução/conversão para WEBP das fotos (`otimizarImagem`).
 *
 * Carregado só quando a pessoa escolhe um PDF (import dinâmico), então não pesa nas demais telas.
 * Usa a build "legacy" do pdf.js, que roda também em iPhones mais antigos.
 */

/** Páginas empilhadas na imagem final (comprovante de banco costuma ter 1; algumas, 2). */
const MAX_PAGINAS = 3;
/** Largura de cada página renderizada (px). A redução final limita o lado maior depois. */
const LARGURA = 1600;
/** Teto de altura da imagem empilhada, para não estourar memória em celular. */
const ALTURA_MAX = 7200;

export function ehPdf(arquivo: File) {
  return arquivo.type === "application/pdf" || /\.pdf$/i.test(arquivo.name);
}

export async function pdfParaCanvas(arquivo: File): Promise<HTMLCanvasElement> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/legacy/build/pdf.worker.min.mjs", import.meta.url).toString();

  const tarefa = pdfjs.getDocument({ data: new Uint8Array(await arquivo.arrayBuffer()) });
  let doc;
  try {
    doc = await tarefa.promise;
  } catch (e) {
    const nome = (e as { name?: string } | null)?.name;
    if (nome === "PasswordException") throw new Error("Esse PDF tem senha. Abra-o, salve sem senha ou tire um print.");
    throw new Error("Não foi possível ler o PDF. Tente outro arquivo ou envie um print do comprovante.");
  }

  try {
    const total = Math.min(doc.numPages, MAX_PAGINAS);
    if (!total) throw new Error("O PDF está vazio.");
    const paginas: HTMLCanvasElement[] = [];
    let altura = 0;
    for (let n = 1; n <= total; n++) {
      const pagina = await doc.getPage(n);
      const base = pagina.getViewport({ scale: 1 });
      const viewport = pagina.getViewport({ scale: LARGURA / base.width });
      if (n > 1 && altura + viewport.height > ALTURA_MAX) break;
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Seu navegador não conseguiu processar o PDF.");
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await pagina.render({ canvas, canvasContext: ctx, viewport }).promise;
      paginas.push(canvas);
      altura += canvas.height;
    }

    if (paginas.length === 1) return paginas[0];
    const final = document.createElement("canvas");
    final.width = LARGURA;
    final.height = altura;
    const ctx = final.getContext("2d");
    if (!ctx) throw new Error("Seu navegador não conseguiu processar o PDF.");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, final.width, final.height);
    let y = 0;
    for (const c of paginas) { ctx.drawImage(c, 0, y); y += c.height; }
    return final;
  } finally {
    void tarefa.destroy();
  }
}
