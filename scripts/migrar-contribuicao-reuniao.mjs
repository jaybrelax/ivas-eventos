// Contribuição nas reuniões (débito de 1 crédito de quem participa). Idempotente.
//
//   node --env-file=.env.local scripts/migrar-contribuicao-reuniao.mjs --check   (só mostra o estado)
//   node --env-file=.env.local scripts/migrar-contribuicao-reuniao.mjs           (cria colunas e acerta os dados)
//
// Colunas:
//   tipos_evento.contribuicao_reuniao   boolean, padrão true   (padrão das reuniões do tipo)
//   tipos_evento.contribuicao_ritual    boolean, padrão true   (rituais com guarnição debitam 1 crédito)
//   eventos.exige_contribuicao          boolean, sem padrão     (null = segue o tipo)
//   candidaturas.credito_id             string(64)              (crédito usado na presença)
//   candidaturas.contribuicao_dispensada boolean, padrão false  (coordenação dispensou a pessoa)
//   creditos.candidatura_id             string(36) + índice     (presença em que o crédito foi usado)
//   movimentos_credito.candidatura_id   string(36)
//
// Dados: a regra vale a partir da ÚLTIMA reunião já realizada e das próximas. As reuniões anteriores a ela recebem
// exige_contribuicao = false, para não cobrar retroativamente. A última e as futuras ficam null (padrão ligado).
import { Client, Query, TablesDB } from "node-appwrite";

for (const nome of ["APPWRITE_ENDPOINT", "APPWRITE_PROJECT_ID", "APPWRITE_API_KEY"]) {
  if (!process.env[nome]) throw new Error(`Variável ausente: ${nome}`);
}
const db = new TablesDB(new Client().setEndpoint(process.env.APPWRITE_ENDPOINT).setProject(process.env.APPWRITE_PROJECT_ID).setKey(process.env.APPWRITE_API_KEY));
const DB = "ivas";
const checar = process.argv.includes("--check");

const COLUNAS = [
  { tabela: "tipos_evento", chave: "contribuicao_reuniao", criar: (b) => db.createBooleanColumn({ ...b, key: "contribuicao_reuniao", required: false, xdefault: true }) },
  { tabela: "tipos_evento", chave: "contribuicao_ritual", criar: (b) => db.createBooleanColumn({ ...b, key: "contribuicao_ritual", required: false, xdefault: true }) },
  { tabela: "eventos", chave: "exige_contribuicao", criar: (b) => db.createBooleanColumn({ ...b, key: "exige_contribuicao", required: false }) },
  { tabela: "candidaturas", chave: "credito_id", criar: (b) => db.createStringColumn({ ...b, key: "credito_id", size: 64, required: false }) },
  { tabela: "candidaturas", chave: "contribuicao_dispensada", criar: (b) => db.createBooleanColumn({ ...b, key: "contribuicao_dispensada", required: false, xdefault: false }) },
  { tabela: "creditos", chave: "candidatura_id", criar: (b) => db.createStringColumn({ ...b, key: "candidatura_id", size: 36, required: false }) },
  { tabela: "movimentos_credito", chave: "candidatura_id", criar: (b) => db.createStringColumn({ ...b, key: "candidatura_id", size: 36, required: false }) },
];

const colunasDe = async (tableId) => (await db.listColumns({ databaseId: DB, tableId, queries: [Query.limit(200)] })).columns;
const achar = async (tabela, chave) => (await colunasDe(tabela)).find((c) => c.key === chave);

async function todasAsLinhas(tableId, queries = []) {
  const todas = [];
  let depois = null;
  for (;;) {
    const q = [Query.limit(500), ...queries, ...(depois ? [Query.cursorAfter(depois)] : [])];
    const r = await db.listRows({ databaseId: DB, tableId, queries: q });
    todas.push(...r.rows);
    if (r.rows.length < 500) return todas;
    depois = r.rows[r.rows.length - 1].$id;
  }
}

/** Data de hoje em Brasília (AAAA-MM-DD). */
const hoje = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Sao_Paulo" }).format(new Date());

async function planoDeDados() {
  const tipos = (await todasAsLinhas("tipos_evento")).filter((t) => t.fechado_guardioes === true);
  if (!tipos.length) return { tipos, ultima: null, antigas: [] };
  const reunioes = (await todasAsLinhas("eventos", [Query.equal("tipo_id", tipos.map((t) => t.$id))]))
    .sort((a, b) => (a.data + a.hora_inicio).localeCompare(b.data + b.hora_inicio));
  const realizadas = reunioes.filter((e) => e.data <= hoje());
  const ultima = realizadas.at(-1) ?? null;
  const antigas = ultima ? reunioes.filter((e) => (e.data + e.hora_inicio) < (ultima.data + ultima.hora_inicio)) : [];
  return { tipos, ultima, antigas };
}

if (checar) {
  for (const { tabela, chave } of COLUNAS) console.log(`Coluna ${tabela}.${chave}: ${(await achar(tabela, chave))?.status ?? "ausente"}`);
  const { tipos, ultima, antigas } = await planoDeDados();
  console.log(`Tipos de reunião: ${tipos.map((t) => t.nome).join(", ") || "nenhum"}`);
  console.log(`Última reunião realizada: ${ultima ? `${ultima.titulo} (${ultima.data})` : "nenhuma"}`);
  const marcadas = antigas.filter((e) => e.exige_contribuicao === false).length;
  console.log(`Reuniões anteriores a ela: ${antigas.length} (${marcadas} já isentas, ${antigas.length - marcadas} a isentar)`);
} else {
  for (const { tabela, chave, criar } of COLUNAS) {
    if (!(await achar(tabela, chave))) { await criar({ databaseId: DB, tableId: tabela }); console.log(`Coluna ${tabela}.${chave} criada.`); }
  }
  for (const { tabela, chave } of COLUNAS) {
    let pronta = false;
    for (let t = 0; t < 60 && !pronta; t++) {
      const c = await achar(tabela, chave);
      if (c?.status === "available") pronta = true;
      else if (c?.status === "failed") throw new Error(`Falha ao criar a coluna ${tabela}.${chave}.`);
      else await new Promise((r) => setTimeout(r, 1000));
    }
    if (!pronta) throw new Error(`Tempo esgotado aguardando ${tabela}.${chave}.`);
  }
  // Índice para achar o crédito de uma presença
  const indices = (await db.listIndexes({ databaseId: DB, tableId: "creditos" })).indexes;
  if (!indices.some((i) => i.key === "ix_cred_candidatura")) {
    await db.createIndex({ databaseId: DB, tableId: "creditos", key: "ix_cred_candidatura", type: "key", columns: ["candidatura_id"] });
    console.log("Índice creditos.ix_cred_candidatura criado.");
  }

  const { tipos, ultima, antigas } = await planoDeDados();
  // Padrão do tipo de reunião: ligado
  for (const t of tipos) {
    if (typeof t.contribuicao_reuniao !== "boolean") {
      await db.updateRow({ databaseId: DB, tableId: "tipos_evento", rowId: t.$id, data: { contribuicao_reuniao: true } });
      console.log(`Tipo "${t.nome}": contribuição ligada por padrão.`);
    }
  }
  // Reuniões anteriores à última realizada: sem cobrança retroativa
  let isentas = 0;
  for (const e of antigas) {
    if (e.exige_contribuicao !== false) {
      await db.updateRow({ databaseId: DB, tableId: "eventos", rowId: e.$id, data: { exige_contribuicao: false } });
      isentas++;
    }
  }
  console.log(`Última reunião realizada: ${ultima ? `${ultima.titulo} (${ultima.data})` : "nenhuma"}. Reuniões isentadas agora: ${isentas}.`);
  console.log("Contribuição nas reuniões pronta no Appwrite.");
}
