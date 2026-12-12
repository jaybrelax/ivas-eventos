// Contribuição própria de cada ritual. Idempotente.
//
//   node --env-file=.env.local scripts/migrar-valor-evento.mjs --check   (só mostra o estado)
//   node --env-file=.env.local scripts/migrar-valor-evento.mjs           (cria a coluna)
//
// Coluna:
//   eventos.valor_contribuicao   float, sem padrão   (null = usa o valor das Configurações; 0 = entrada franca)
//
// Não altera nenhum evento existente: todos continuam null, ou seja, seguem o valor padrão.
import { Client, Query, TablesDB } from "node-appwrite";

for (const nome of ["APPWRITE_ENDPOINT", "APPWRITE_PROJECT_ID", "APPWRITE_API_KEY"]) {
  if (!process.env[nome]) throw new Error(`Variável ausente: ${nome}`);
}
const db = new TablesDB(new Client().setEndpoint(process.env.APPWRITE_ENDPOINT).setProject(process.env.APPWRITE_PROJECT_ID).setKey(process.env.APPWRITE_API_KEY));
const DB = "ivas";
const checar = process.argv.includes("--check");

const colunas = (await db.listColumns({ databaseId: DB, tableId: "eventos", queries: [Query.limit(200)] })).columns;
const existe = colunas.find((c) => c.key === "valor_contribuicao");
console.log(`eventos.valor_contribuicao: ${existe ? `já existe (${existe.status})` : "falta criar"}`);
if (existe || checar) process.exit(0);

await db.createFloatColumn({ databaseId: DB, tableId: "eventos", key: "valor_contribuicao", required: false, min: 0 });
console.log("Coluna criada. O Appwrite leva alguns segundos para disponibilizá-la.");
