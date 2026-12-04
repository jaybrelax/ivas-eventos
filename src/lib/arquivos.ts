import "server-only";
import { AwsClient } from "aws4fetch";
import { InputFile } from "node-appwrite/file";
import { createAdminClient } from "./appwrite";
import { BUCKET_ID } from "./config";

/**
 * Armazenamento de arquivos (imagens, logos, comprovantes, fotos da Central).
 *
 * Com as variáveis R2_* configuradas, grava no Cloudflare R2:
 * - bucket `midia` (capas, logos, fotos) → bucket público do R2, chave = ID do arquivo;
 * - buckets privados (`comprovantes`, `central`) → bucket privado do R2, chave = `<bucket>/<ID>`.
 * Sem elas, continua no Storage do Appwrite, como antes.
 *
 * As leituras procuram primeiro no R2 e, se o arquivo ainda não foi migrado, no Appwrite:
 * os IDs gravados no banco continuam valendo durante e depois da migração.
 * A interface imita a do `storage` do Appwrite para a troca ser direta nos chamadores.
 */

export type InfoArquivo = { $id: string; name: string; mimeType: string; sizeOriginal: number; $updatedAt: string };
type Alvo = { bucketId: string; fileId: string };

const CACHE_PUBLICO = "public, max-age=31536000, immutable";
const ID_VALIDO = /^[A-Za-z0-9._-]{1,64}$/;

const TIPOS: Record<string, string> = {
  webp: "image/webp", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif",
  svg: "image/svg+xml", avif: "image/avif", pdf: "application/pdf",
};
const tipoPorNome = (nome: string) => TIPOS[/\.([a-z0-9]+)$/i.exec(nome)?.[1]?.toLowerCase() ?? ""] ?? "application/octet-stream";

const InputFileDe = (bytes: Uint8Array, nome: string) => InputFile.fromBuffer(bytes, nome);

// Guarda o cliente junto das chaves que o criaram: se o .env mudar (dev), cria outro.
let cliente: { chave: string; c: AwsClient } | null = null;
function r2(): AwsClient | null {
  const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_PUBLICO, R2_BUCKET_PRIVADO } = process.env;
  if (!(R2_ACCOUNT_ID && R2_ACCESS_KEY_ID && R2_SECRET_ACCESS_KEY && R2_BUCKET_PUBLICO && R2_BUCKET_PRIVADO)) return null;
  const chave = `${R2_ACCESS_KEY_ID}:${R2_SECRET_ACCESS_KEY}`;
  if (cliente?.chave !== chave) {
    cliente = { chave, c: new AwsClient({ accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY, service: "s3", region: "auto" }) };
  }
  return cliente.c;
}

/** true quando os arquivos novos vão para o Cloudflare R2. */
export const r2Ativo = () => r2() !== null;

function endereco({ bucketId, fileId }: Alvo) {
  if (!ID_VALIDO.test(fileId)) throw Object.assign(new Error("ID de arquivo inválido."), { code: 404 });
  const publico = bucketId === BUCKET_ID;
  const bucket = publico ? process.env.R2_BUCKET_PUBLICO : process.env.R2_BUCKET_PRIVADO;
  const chave = publico ? fileId : `${encodeURIComponent(bucketId)}/${fileId}`;
  return `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com/${bucket}/${chave}`;
}

function naoEncontrado(): never {
  throw Object.assign(new Error("Arquivo não encontrado."), { code: 404 });
}

function infoDaResposta(fileId: string, r: Response): InfoArquivo {
  const nome = r.headers.get("x-amz-meta-nome");
  const modificado = r.headers.get("last-modified");
  return {
    $id: fileId,
    name: nome ? decodeURIComponent(nome) : fileId,
    mimeType: r.headers.get("content-type") ?? "application/octet-stream",
    sizeOriginal: Number(r.headers.get("content-length") ?? 0),
    $updatedAt: modificado ? new Date(modificado).toISOString() : new Date(0).toISOString(),
  };
}

async function r2Pedir(alvo: Alvo, init: RequestInit) {
  const c = r2()!;
  return c.fetch(endereco(alvo), init);
}

async function createFile({ bucketId, fileId, file }: Alvo & { file: InputFile }): Promise<InfoArquivo> {
  if (!r2()) {
    const f = await createAdminClient().storage.createFile({ bucketId, fileId, file });
    return { $id: f.$id, name: f.name, mimeType: f.mimeType, sizeOriginal: f.sizeOriginal, $updatedAt: f.$updatedAt };
  }
  const bytes = new Uint8Array(await (await file.toFile()).arrayBuffer());
  const nome = file.filename || fileId;
  const tipo = tipoPorNome(nome);
  const r = await r2Pedir({ bucketId, fileId }, {
    method: "PUT",
    body: bytes,
    headers: {
      "Content-Type": tipo,
      "x-amz-meta-nome": encodeURIComponent(nome),
      ...(bucketId === BUCKET_ID ? { "Cache-Control": CACHE_PUBLICO } : {}),
    },
  });
  if (!r.ok) throw new Error(`R2: falha ao gravar (${r.status}).`);
  // Espelho no Appwrite: a Function gerar-imagem e o app da Guarnição ainda leem capas e logos de lá.
  // Desligue (R2_ESPELHAR_APPWRITE=0) depois que os dois passarem a ler do R2.
  if (process.env.R2_ESPELHAR_APPWRITE !== "0") {
    await createAdminClient().storage.createFile({ bucketId, fileId, file: InputFileDe(bytes, nome) }).catch((e) => {
      console.error("Espelho Appwrite:", e instanceof Error ? e.message : e);
    });
  }
  return { $id: fileId, name: nome, mimeType: tipo, sizeOriginal: bytes.byteLength, $updatedAt: new Date().toISOString() };
}

async function getFile(alvo: Alvo): Promise<InfoArquivo> {
  if (r2()) {
    const r = await r2Pedir(alvo, { method: "HEAD" });
    if (r.ok) return infoDaResposta(alvo.fileId, r);
    if (r.status !== 404) throw new Error(`R2: falha ao consultar (${r.status}).`);
  }
  const f = await createAdminClient().storage.getFile(alvo).catch(() => naoEncontrado());
  return { $id: f.$id, name: f.name, mimeType: f.mimeType, sizeOriginal: f.sizeOriginal, $updatedAt: f.$updatedAt };
}

async function getFileView(alvo: Alvo): Promise<ArrayBuffer> {
  if (r2()) {
    const r = await r2Pedir(alvo, { method: "GET" });
    if (r.ok) return r.arrayBuffer();
    if (r.status !== 404) throw new Error(`R2: falha ao ler (${r.status}).`);
  }
  return createAdminClient().storage.getFileView(alvo).catch(() => naoEncontrado());
}

/** Apaga nos dois lugares: o arquivo pode ainda estar só no Appwrite (antes da migração). */
async function deleteFile(alvo: Alvo): Promise<void> {
  const tarefas: Promise<unknown>[] = [createAdminClient().storage.deleteFile(alvo).catch(() => {})];
  if (r2()) {
    tarefas.push(
      r2Pedir(alvo, { method: "DELETE" }).then((r) => {
        if (!r.ok && r.status !== 404) throw new Error(`R2: falha ao apagar (${r.status}).`);
      }),
    );
  }
  await Promise.all(tarefas);
}

export const arquivos = { createFile, getFile, getFileView, deleteFile };
