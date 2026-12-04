// Adiciona a coluna `destaque` (checkbox "Destaque" dos pacotes) em planos_pacote. Só cria a coluna; não altera linhas.
// Uso: node --env-file=.env.local scripts/migrar-destaque-pacote.mjs
//       node --env-file=.env.local scripts/migrar-destaque-pacote.mjs --check

import { AppwriteException, Client, TablesDB } from "node-appwrite";

for (const nome of ["APPWRITE_ENDPOINT", "APPWRITE_PROJECT_ID", "APPWRITE_API_KEY"]) if (!process.env[nome]) throw new Error(`Variável ausente: ${nome}`);
const client = new Client().setEndpoint(process.env.APPWRITE_ENDPOINT).setProject(process.env.APPWRITE_PROJECT_ID).setKey(process.env.APPWRITE_API_KEY);
const db = new TablesDB(client);
const DB = "ivas";
const TABELA = "planos_pacote";

const { columns } = await db.listColumns({ databaseId: DB, tableId: TABELA });
const existe = columns.some((c) => c.key === "destaque");

if (process.argv.includes("--check")) {
  console.log(`${TABELA}.destaque: ${existe ? "ok" : "AUSENTE"}`);
} else if (existe) {
  console.log(`  · ${TABELA}.destaque (já existe)`);
} else {
  try {
    await db.createBooleanColumn({ databaseId: DB, tableId: TABELA, key: "destaque", required: false, xdefault: false });
  } catch (e) {
    if (!(e instanceof AppwriteException && e.code === 409)) throw e;
  }
  for (let n = 0; n < 60; n++) {
    const { columns: atuais } = await db.listColumns({ databaseId: DB, tableId: TABELA });
    if (atuais.some((c) => c.status === "failed")) throw new Error(`Uma coluna de ${TABELA} falhou ao criar.`);
    if (atuais.every((c) => c.status === "available")) break;
    await new Promise((r) => setTimeout(r, 1000));
  }
  console.log(`  ✓ ${TABELA}.destaque`);
}
