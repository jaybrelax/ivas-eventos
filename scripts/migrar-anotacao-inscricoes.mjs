// node --env-file=.env.local scripts/migrar-anotacao-inscricoes.mjs [--check]
import { AppwriteException, Client, TablesDB } from "node-appwrite";

const client = new Client()
  .setEndpoint(process.env.APPWRITE_ENDPOINT)
  .setProject(process.env.APPWRITE_PROJECT_ID)
  .setKey(process.env.APPWRITE_API_KEY);
const db = new TablesDB(client);
const tabela = { databaseId: "ivas", tableId: "inscricoes" };
const coluna = (await db.listColumns(tabela)).columns.find((item) => item.key === "anotacao");

if (process.argv.includes("--check")) {
  console.log(coluna ? `inscricoes.anotacao: ${coluna.status}` : "inscricoes.anotacao: ausente");
} else {
  if (!coluna) {
    try {
      await db.createVarcharColumn({ ...tabela, key: "anotacao", size: 2000, required: false });
      console.log("Coluna inscricoes.anotacao criada.");
    } catch (erro) {
      if (!(erro instanceof AppwriteException && erro.code === 409)) throw erro;
    }
  }
  let disponivel = false;
  for (let tentativa = 0; tentativa < 60; tentativa++) {
    const atual = (await db.listColumns(tabela)).columns.find((item) => item.key === "anotacao");
    if (atual?.status === "available") { disponivel = true; break; }
    if (atual?.status === "failed") throw new Error("A coluna de anotação falhou ao ser criada.");
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  if (!disponivel) throw new Error("A coluna de anotação ainda não está disponível.");
  console.log("inscricoes.anotacao: disponível");
}
