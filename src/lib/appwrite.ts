import "server-only";
import { cookies } from "next/headers";
import { Agent } from "undici";
import { Account, Client, TablesDB, Users } from "node-appwrite";
import { SESSION_COOKIE } from "./config";
import { dadosMudaram } from "./cache-dados";

function env(name: string) {
  const v = process.env[name];
  if (!v) throw new Error(`Variável de ambiente ausente: ${name} (veja .env.example)`);
  return v;
}

// Não há driver SQL nem PgBouncer aqui: o app fala HTTPS com o Appwrite, e quem mantém o pool
// com o MariaDB é o próprio servidor do Appwrite (limites reais: max_connections e workers, lá).
// Do lado da Vercel, um só pool HTTP por instância (sobrevive ao HMR do dev e ao reuso da função):
// reaproveita as conexões TLS e limita quantas abrem ao mesmo tempo quando uma página dispara várias consultas.
// Tempos limite generosos: um Appwrite travado libera a conexão em vez de prender o pool até a função morrer.
const g = globalThis as typeof globalThis & { __appwriteAgent?: Agent };
const agente = (g.__appwriteAgent ??= new Agent({
  connections: Number(process.env.APPWRITE_MAX_CONEXOES) || 6, // simultâneas por instância; o excedente espera na fila
  keepAliveTimeout: 10_000, // conexão ociosa fecha em 10 s
  keepAliveMaxTimeout: 30_000, // nem o servidor segura uma ociosa por mais de 30 s
  connect: { timeout: 10_000 },
  headersTimeout: 60_000, // resposta começa em até 60 s
  bodyTimeout: 120_000, // e não fica parada mais de 120 s
}));

// Tempo esgotado: o servidor está lento, não fora. Repetir só triplicaria a carga e o tempo de espera.
const TEMPO_ESGOTADO = new Set(["UND_ERR_HEADERS_TIMEOUT", "UND_ERR_BODY_TIMEOUT"]);

// Falhas antes de a conexão existir: o pedido não chegou ao servidor, repetir é seguro em qualquer método.
const ERROS_DE_CONEXAO = new Set([
  "UND_ERR_CONNECT_TIMEOUT", "ECONNREFUSED", "ETIMEDOUT", "ENOTFOUND", "EAI_AGAIN", "ENETUNREACH", "EHOSTUNREACH",
]);
const ESPERAS_MS = [300, 1000];

function codigos(e: unknown): string[] {
  const out: string[] = [];
  for (let c = e, i = 0; c && typeof c === "object" && i < 5; c = (c as { cause?: unknown }).cause, i++) {
    const code = (c as { code?: unknown }).code;
    if (typeof code === "string") out.push(code);
    for (const sub of (c as { errors?: unknown[] }).errors ?? []) codigos(sub).forEach((x) => out.push(x));
  }
  return out;
}

/** Só erros de rede (o "fetch failed" do undici); AppwriteException (4xx/5xx) nunca é repetida. */
function podeRepetir(e: unknown, method: string) {
  if (!(e instanceof TypeError) || e.message !== "fetch failed") return false;
  if (codigos(e).some((c) => TEMPO_ESGOTADO.has(c))) return false;
  // GET é idempotente: repete também conexão derrubada no meio (ECONNRESET, socket fechado).
  return method.toUpperCase() === "GET" || codigos(e).some((c) => ERROS_DE_CONEXAO.has(c));
}

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

class ClienteResiliente extends Client {
  prepareRequest(...args: Parameters<Client["prepareRequest"]>) {
    const req = super.prepareRequest(...args);
    req.options.dispatcher ??= agente;
    return req;
  }

  async call(...args: Parameters<Client["call"]>) {
    for (let tentativa = 0; ; tentativa++) {
      try {
        const resposta = await super.call(...args);
        // Gravação concluída: apaga do cache do servidor os dados afetados (configuração, usuários)
        dadosMudaram(args[0], args[1].pathname, args[3]);
        return resposta;
      } catch (e) {
        if (tentativa >= ESPERAS_MS.length || !podeRepetir(e, args[0])) throw e;
        console.warn(`[appwrite] ${args[0]} ${args[1].pathname} falhou (${codigos(e)[0] ?? "rede"}); nova tentativa ${tentativa + 1}/${ESPERAS_MS.length}`);
        await esperar(ESPERAS_MS[tentativa] + Math.random() * 200);
      }
    }
  }
}

function baseClient() {
  return new ClienteResiliente()
    .setEndpoint(env("APPWRITE_ENDPOINT"))
    .setProject(env("APPWRITE_PROJECT_ID"));
}

/** Cliente com a chave de API: só roda no servidor. */
export function createAdminClient() {
  const client = baseClient().setKey(env("APPWRITE_API_KEY"));
  return {
    account: new Account(client),
    tablesDB: new TablesDB(client),
    users: new Users(client),
  };
}

/** Cliente da sessão do usuário logado (cookie httpOnly). */
export async function createSessionClient() {
  const secret = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!secret) return null;
  const client = baseClient().setSession(secret);
  return { account: new Account(client) };
}
