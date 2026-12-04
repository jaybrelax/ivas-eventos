import "server-only";
import { AwsClient } from "aws4fetch";
import type { InputFile } from "node-appwrite/file";
import { BUCKET_ID } from "./config";

/**
 * Armazenamento de arquivos (imagens, logos, comprovantes, fotos da Central) no Cloudflare R2.
 * - bucket `midia` (capas, logos, fotos) → R2_BUCKET_PUBLICO, chave = ID do arquivo;
 * - buckets privados (`comprovantes`, `central`) → R2_BUCKET_PRIVADO, chave = `<bucket>/<ID>`.
 * Os IDs são os mesmos que o Storage do Appwrite usava (scripts/migrar-r2.mjs copiou tudo mantendo-os),
 * então as colunas do banco que guardam IDs de arquivo continuam valendo.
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

// Guarda o cliente junto das chaves que o criaram: se o .env mudar (dev), cria outro.
let cliente: { chave: string; c: AwsClient } | null = null;
function r2(): AwsClient {
  const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_PUBLICO, R2_BUCKET_PRIVADO } = process.env;
  if (!(R2_ACCOUNT_ID && R2_ACCESS_KEY_ID && R2_SECRET_ACCESS_KEY && R2_BUCKET_PUBLICO && R2_BUCKET_PRIVADO)) {
    throw new Error("Armazenamento não configurado: defina as variáveis R2_* (veja .env.example).");
  }
  const chave = `${R2_ACCESS_KEY_ID}:${R2_SECRET_ACCESS_KEY}`;
  if (cliente?.chave !== chave) {
    cliente = { chave, c: new AwsClient({ accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY, service: "s3", region: "auto" }) };
  }
  return cliente.c;
}

function naoEncontrado(): never {
  throw Object.assign(new Error("Arquivo não encontrado."), { code: 404 });
}

function endereco({ bucketId, fileId }: Alvo) {
  if (!ID_VALIDO.test(fileId)) naoEncontrado();
  const publico = bucketId === BUCKET_ID;
  const bucket = publico ? process.env.R2_BUCKET_PUBLICO : process.env.R2_BUCKET_PRIVADO;
  const chave = publico ? fileId : `${encodeURIComponent(bucketId)}/${fileId}`;
  return `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com/${bucket}/${chave}`;
}

async function pedir(alvo: Alvo, init: RequestInit) {
  const c = r2();
  return c.fetch(endereco(alvo), init);
}

async function createFile({ bucketId, fileId, file }: Alvo & { file: InputFile }): Promise<InfoArquivo> {
  const bytes = new Uint8Array(await (await file.toFile()).arrayBuffer());
  const nome = file.filename || fileId;
  const tipo = tipoPorNome(nome);
  const r = await pedir({ bucketId, fileId }, {
    method: "PUT",
    body: bytes,
    headers: {
      "Content-Type": tipo,
      "x-amz-meta-nome": encodeURIComponent(nome),
      ...(bucketId === BUCKET_ID ? { "Cache-Control": CACHE_PUBLICO } : {}),
    },
  });
  if (!r.ok) throw new Error(`R2: falha ao gravar (${r.status}).`);
  return { $id: fileId, name: nome, mimeType: tipo, sizeOriginal: bytes.byteLength, $updatedAt: new Date().toISOString() };
}

async function getFile(alvo: Alvo): Promise<InfoArquivo> {
  const r = await pedir(alvo, { method: "HEAD" });
  if (r.status === 404) naoEncontrado();
  if (!r.ok) throw new Error(`R2: falha ao consultar (${r.status}).`);
  const nome = r.headers.get("x-amz-meta-nome");
  const modificado = r.headers.get("last-modified");
  return {
    $id: alvo.fileId,
    name: nome ? decodeURIComponent(nome) : alvo.fileId,
    mimeType: r.headers.get("content-type") ?? "application/octet-stream",
    sizeOriginal: Number(r.headers.get("content-length") ?? 0),
    $updatedAt: modificado ? new Date(modificado).toISOString() : new Date(0).toISOString(),
  };
}

async function getFileView(alvo: Alvo): Promise<ArrayBuffer> {
  const r = await pedir(alvo, { method: "GET" });
  if (r.status === 404) naoEncontrado();
  if (!r.ok) throw new Error(`R2: falha ao ler (${r.status}).`);
  return r.arrayBuffer();
}

async function deleteFile(alvo: Alvo): Promise<void> {
  const r = await pedir(alvo, { method: "DELETE" });
  if (!r.ok && r.status !== 404) throw new Error(`R2: falha ao apagar (${r.status}).`);
}

export const arquivos = { createFile, getFile, getFileView, deleteFile };
