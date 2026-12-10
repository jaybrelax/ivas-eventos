// WhatsApp (OpenWA): chave e preferências na linha separada "whatsapp" da tabela instituto. Idempotente.
//
//   node --env-file=.env.local scripts/migrar-whatsapp.mjs --check   (só mostra o estado)
//   node --env-file=.env.local scripts/migrar-whatsapp.mjs           (cria as colunas)
//
// Colunas:
//   instituto.whatsapp_api_key   string(512)    chave da API do OpenWA (só lida no servidor)
//   instituto.config_whatsapp    string(4000)   JSON com URL, sessão e preferências
//   instituto.mensagens_whatsapp string(20000)  JSON com as mensagens automáticas (vira TEXT no MariaDB, fora do limite de linha)
import { Client, Query, TablesDB } from "node-appwrite";

for (const nome of ["APPWRITE_ENDPOINT", "APPWRITE_PROJECT_ID", "APPWRITE_API_KEY"]) {
  if (!process.env[nome]) throw new Error(`Variável ausente: ${nome}`);
}
const db = new TablesDB(new Client().setEndpoint(process.env.APPWRITE_ENDPOINT).setProject(process.env.APPWRITE_PROJECT_ID).setKey(process.env.APPWRITE_API_KEY));
const DB = "ivas";
const TABELA = "instituto";
const checar = process.argv.includes("--check");

const COLUNAS = [
  { chave: "whatsapp_api_key", criar: (b) => db.createStringColumn({ ...b, key: "whatsapp_api_key", size: 512, required: false }) },
  { chave: "config_whatsapp", criar: (b) => db.createStringColumn({ ...b, key: "config_whatsapp", size: 4000, required: false }) },
  { chave: "mensagens_whatsapp", criar: (b) => db.createStringColumn({ ...b, key: "mensagens_whatsapp", size: 20000, required: false }) },
];

const achar = async (chave) => (await db.listColumns({ databaseId: DB, tableId: TABELA, queries: [Query.limit(200)] })).columns.find((c) => c.key === chave);

if (checar) {
  for (const { chave } of COLUNAS) console.log(`Coluna ${TABELA}.${chave}: ${(await achar(chave))?.status ?? "ausente"}`);
} else {
  for (const { chave, criar } of COLUNAS) {
    if (!(await achar(chave))) { await criar({ databaseId: DB, tableId: TABELA }); console.log(`Coluna ${TABELA}.${chave} criada.`); }
  }
  for (const { chave } of COLUNAS) {
    let pronta = false;
    for (let t = 0; t < 60 && !pronta; t++) {
      const c = await achar(chave);
      if (c?.status === "available") pronta = true;
      else if (c?.status === "failed") throw new Error(`Falha ao criar a coluna ${TABELA}.${chave}.`);
      else await new Promise((r) => setTimeout(r, 1000));
    }
    if (!pronta) throw new Error(`Tempo esgotado aguardando ${TABELA}.${chave}.`);
  }
  console.log("Colunas do WhatsApp prontas no Appwrite.");
}
