// Cria os campos privados de configuração e histórico de webhooks no Instituto.
// node --env-file=.env.local scripts/migrar-webhooks.mjs
import assert from "node:assert/strict";
import { AppwriteException, Client, TablesDB } from "node-appwrite";

const { APPWRITE_ENDPOINT, APPWRITE_PROJECT_ID, APPWRITE_API_KEY } = process.env;
if (!APPWRITE_ENDPOINT || !APPWRITE_PROJECT_ID || !APPWRITE_API_KEY) throw new Error("Configure o acesso ao Appwrite.");
const db = new TablesDB(new Client().setEndpoint(APPWRITE_ENDPOINT).setProject(APPWRITE_PROJECT_ID).setKey(APPWRITE_API_KEY));
for (const key of ["config_webhooks", "config_webhook_logs"]) {
  try { await db.createTextColumn({ databaseId: "ivas", tableId: "instituto", key, required: false }); console.log(`${key}: criada.`); }
  catch (e) { if (e instanceof AppwriteException && e.code === 409) console.log(`${key}: já existe.`); else throw e; }
}
if (process.argv.includes("--verificar")) {
  for (const key of ["config_webhooks", "config_webhook_logs"]) {
    const coluna = await db.getColumn({ databaseId: "ivas", tableId: "instituto", key });
    assert.equal(coluna.status, "available");
  }
  console.log("Verificado: os dois campos JSON estão disponíveis.");
}
