// Copia os arquivos do Storage do Appwrite para o Cloudflare R2, mantendo os mesmos IDs
// (as colunas do banco que guardam IDs de arquivo continuam valendo sem alteração).
//
//   npm run migrar:r2 -- --simular   lista o que seria copiado, sem gravar nada
//   npm run migrar:r2                copia o que ainda não está no R2 (pode rodar de novo sem duplicar)
//
// midia        → bucket público (R2_BUCKET_PUBLICO), chave = ID
// comprovantes → bucket privado (R2_BUCKET_PRIVADO), chave = comprovantes/ID
// central      → bucket privado (R2_BUCKET_PRIVADO), chave = central/ID
// Os arquivos NÃO são apagados do Appwrite: o app ainda os usa como reserva até a migração ser conferida.
import { AwsClient } from "aws4fetch";
import { Client, Query, Storage } from "node-appwrite";

const {
  APPWRITE_ENDPOINT, APPWRITE_PROJECT_ID, APPWRITE_API_KEY,
  R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_PUBLICO, R2_BUCKET_PRIVADO,
} = process.env;
if (!APPWRITE_ENDPOINT || !APPWRITE_PROJECT_ID || !APPWRITE_API_KEY) throw new Error("Configure o acesso ao Appwrite.");
if (!R2_ACCOUNT_ID || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY || !R2_BUCKET_PUBLICO || !R2_BUCKET_PRIVADO) throw new Error("Configure as variáveis R2_* (veja .env.example).");

const simular = process.argv.includes("--simular");
const storage = new Storage(new Client().setEndpoint(APPWRITE_ENDPOINT).setProject(APPWRITE_PROJECT_ID).setKey(APPWRITE_API_KEY));
const r2 = new AwsClient({ accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY, service: "s3", region: "auto" });

const BUCKETS = [
  { appwrite: "midia", r2: R2_BUCKET_PUBLICO, chave: (id) => id, cache: "public, max-age=31536000, immutable" },
  { appwrite: "comprovantes", r2: R2_BUCKET_PRIVADO, chave: (id) => `comprovantes/${id}` },
  { appwrite: "central", r2: R2_BUCKET_PRIVADO, chave: (id) => `central/${id}` },
];

const url = (bucket, chave) => `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com/${bucket}/${chave}`;

async function* listarTodos(bucketId) {
  let cursor;
  for (;;) {
    const queries = [Query.limit(100), ...(cursor ? [Query.cursorAfter(cursor)] : [])];
    const { files } = await storage.listFiles({ bucketId, queries });
    if (!files.length) return;
    yield* files;
    cursor = files[files.length - 1].$id;
  }
}

let copiados = 0, existentes = 0, falhas = 0, bytesTotal = 0;
for (const b of BUCKETS) {
  console.log(`\n▸ ${b.appwrite} → ${b.r2}`);
  for await (const f of listarTodos(b.appwrite)) {
    const destino = url(b.r2, b.chave(f.$id));
    try {
      const ja = await r2.fetch(destino, { method: "HEAD" });
      if (ja.ok) { existentes++; continue; }
      if (ja.status !== 404) throw new Error(`HEAD ${ja.status}`);
      if (simular) { console.log(`  copiaria ${f.$id} (${f.name}, ${(f.sizeOriginal / 1024).toFixed(0)} KB)`); copiados++; bytesTotal += f.sizeOriginal; continue; }
      const bytes = new Uint8Array(await storage.getFileView({ bucketId: b.appwrite, fileId: f.$id }));
      const r = await r2.fetch(destino, {
        method: "PUT",
        body: bytes,
        headers: {
          "Content-Type": f.mimeType || "application/octet-stream",
          "x-amz-meta-nome": encodeURIComponent(f.name),
          ...(b.cache ? { "Cache-Control": b.cache } : {}),
        },
      });
      if (!r.ok) throw new Error(`PUT ${r.status} ${(await r.text()).slice(0, 200)}`);
      copiados++; bytesTotal += bytes.byteLength;
      console.log(`  ✓ ${f.$id} (${f.name})`);
    } catch (e) {
      falhas++;
      console.error(`  ✗ ${f.$id}: ${e instanceof Error ? e.message : e}`);
    }
  }
}

console.log(`\n${simular ? "Simulação" : "Concluído"}: ${copiados} ${simular ? "a copiar" : "copiados"} (${(bytesTotal / 1048576).toFixed(1)} MB), ${existentes} já no R2, ${falhas} com falha.`);
if (falhas) process.exitCode = 1;
