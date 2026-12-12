// Guarnição ligada em um evento específico (tipos que não contam como ritual). Idempotente.
//
//   node --env-file=.env.local scripts/migrar-guarnicao-evento.mjs --check   (só mostra o estado)
//   node --env-file=.env.local scripts/migrar-guarnicao-evento.mjs           (cria a coluna)
//
// Coluna:
//   eventos.guarnicao_ativa   boolean, sem padrão   (true = os guardiões se candidatam a este evento no app da Guarnição)
//
// Não altera nenhum evento existente: todos continuam null, ou seja, seguem só a regra do tipo.
import { Client, Query, TablesDB } from "node-appwrite";

for (const nome of ["APPWRITE_ENDPOINT", "APPWRITE_PROJECT_ID", "APPWRITE_API_KEY"]) {
  if (!process.env[nome]) throw new Error(`Variável ausente: ${nome}`);
}
const db = new TablesDB(new Client().setEndpoint(process.env.APPWRITE_ENDPOINT).setProject(process.env.APPWRITE_PROJECT_ID).setKey(process.env.APPWRITE_API_KEY));
const DB = "ivas";
const checar = process.argv.includes("--check");

const colunas = (await db.listColumns({ databaseId: DB, tableId: "eventos", queries: [Query.limit(200)] })).columns;
const existe = colunas.find((c) => c.key === "guarnicao_ativa");
console.log(`eventos.guarnicao_ativa: ${existe ? `já existe (${existe.status})` : "falta criar"}`);
if (existe || checar) process.exit(0);

await db.createBooleanColumn({ databaseId: DB, tableId: "eventos", key: "guarnicao_ativa", required: false });
console.log("Coluna criada. O Appwrite leva alguns segundos para disponibilizá-la.");
