import "server-only";
import { createAdminClient } from "./appwrite";
import { DB_ID, TABLES, WHATSAPP_ROW_ID } from "./config";

/** Preferências do WhatsApp (OpenWA), guardadas em JSON na linha "whatsapp" da tabela instituto. */
export type PreferenciasWhatsApp = {
  /** Chave geral: desligada, nenhuma mensagem automática é enviada (o teste manual continua funcionando). */
  ativo: boolean;
  /** Endereço do OpenWA, sem barra no fim (ex.: https://wa.exemplo.com). */
  url: string;
  sessaoId: string;
  sessaoNome: string;
  /** Número que recebe a mensagem de teste (só dígitos). */
  numeroTeste: string;
  /** DDI colocado nos números cadastrados sem código do país. */
  ddiPadrao: string;
  /** Texto opcional acrescentado ao fim das mensagens. */
  assinatura: string;
};

export const PREFERENCIAS_WHATSAPP_PADRAO: PreferenciasWhatsApp = { ativo: false, url: "", sessaoId: "", sessaoNome: "", numeroTeste: "", ddiPadrao: "55", assinatura: "" };

export type ConfigWhatsApp = { chave: string | null; preferencias: PreferenciasWhatsApp };

const texto = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

export function lerPreferenciasWhatsApp(valor: unknown): PreferenciasWhatsApp {
  try {
    const o = JSON.parse(typeof valor === "string" ? valor : "{}") ?? {};
    return {
      ativo: o.ativo === true,
      url: texto(o.url, 300).replace(/\/+$/, ""),
      sessaoId: texto(o.sessaoId, 100),
      sessaoNome: texto(o.sessaoNome, 100),
      numeroTeste: texto(o.numeroTeste, 20).replace(/\D/g, ""),
      ddiPadrao: texto(o.ddiPadrao, 4).replace(/\D/g, "") || "55",
      assinatura: texto(o.assinatura, 500),
    };
  } catch {
    return PREFERENCIAS_WHATSAPP_PADRAO;
  }
}

/** Chave da API e preferências. Só para código de servidor: a chave nunca vai ao navegador. */
export async function getConfigWhatsApp(): Promise<ConfigWhatsApp> {
  const { tablesDB } = createAdminClient();
  try {
    const row = await tablesDB.getRow({ databaseId: DB_ID, tableId: TABLES.instituto, rowId: WHATSAPP_ROW_ID });
    const r = row as unknown as { whatsapp_api_key?: string | null; config_whatsapp?: string | null };
    return { chave: r.whatsapp_api_key?.trim() || null, preferencias: lerPreferenciasWhatsApp(r.config_whatsapp) };
  } catch {
    return { chave: null, preferencias: PREFERENCIAS_WHATSAPP_PADRAO };
  }
}

/** URL https sem barra final, ou null quando inválida. */
export function urlOpenWAValida(valor: string): string | null {
  try {
    const u = new URL(valor.trim());
    if (u.protocol !== "https:" || u.username || u.password) return null;
    return `${u.origin}${u.pathname.replace(/\/+$/, "")}`;
  } catch {
    return null;
  }
}

/** Só dígitos, com o DDI padrão quando o número parece nacional (10 ou 11 dígitos no Brasil). */
export function normalizarNumero(telefone: string, ddi = "55"): string | null {
  let n = telefone.replace(/\D/g, "").replace(/^0+/, "");
  if (!n) return null;
  if (n.length <= 11) n = ddi + n;
  return n.length >= 10 && n.length <= 15 ? n : null;
}

export type StatusSessao = "created" | "initializing" | "qr_ready" | "authenticating" | "ready" | "disconnected" | "action_required" | "failed";
export type SessaoOpenWA = { id: string; name: string; status: StatusSessao | string; phone: string | null; pushName: string | null; engineLoaded: boolean; lastError: string | null };

type Conexao = { url: string; chave: string };

async function openwa<T>({ url, chave }: Conexao, caminho: string, init: RequestInit = {}): Promise<T> {
  let resposta: Response;
  try {
    resposta = await fetch(`${url}/api${caminho}`, {
      ...init,
      headers: { "X-API-Key": chave, Accept: "application/json", ...(init.body ? { "Content-Type": "application/json" } : {}), ...init.headers },
      signal: AbortSignal.timeout(15_000),
      cache: "no-store",
    });
  } catch (e) {
    const tempo = e instanceof Error && e.name === "TimeoutError";
    throw new Error(tempo ? "O OpenWA demorou para responder. Confira se o servidor está no ar." : "Não foi possível falar com o OpenWA. Confira o endereço.");
  }
  if (resposta.status === 401) throw new Error("O OpenWA recusou a chave. Confira a chave da API.");
  if (resposta.status === 403) throw new Error("A chave não tem permissão para isso. Use uma chave com papel operator ou admin.");
  if (resposta.status === 404) throw new Error("O OpenWA não encontrou esse recurso. Confira o endereço e a sessão escolhida.");
  if (!resposta.ok) {
    const corpo = await resposta.json().catch(() => null) as { message?: string | string[] } | null;
    const msg = Array.isArray(corpo?.message) ? corpo.message.join(" ") : corpo?.message;
    throw new Error(`O OpenWA respondeu com erro ${resposta.status}${msg ? `: ${String(msg).slice(0, 200)}` : "."}`);
  }
  return (await resposta.json().catch(() => ({}))) as T;
}

const paraSessao = (s: Partial<SessaoOpenWA> & Record<string, unknown>): SessaoOpenWA => ({
  id: String(s.id ?? ""), name: String(s.name ?? ""), status: String(s.status ?? "created"),
  phone: typeof s.phone === "string" ? s.phone : null, pushName: typeof s.pushName === "string" ? s.pushName : null,
  engineLoaded: s.engineLoaded === true, lastError: typeof s.lastError === "string" ? s.lastError : null,
});

export async function listarSessoes(c: Conexao): Promise<SessaoOpenWA[]> {
  const r = await openwa<unknown>(c, "/sessions?limit=100");
  const lista = Array.isArray(r) ? r : Array.isArray((r as { data?: unknown })?.data) ? (r as { data: unknown[] }).data : [];
  return lista.map((s) => paraSessao(s as Record<string, unknown>));
}

export async function statusSessao(c: Conexao, id: string) {
  return paraSessao(await openwa<Record<string, unknown>>(c, `/sessions/${encodeURIComponent(id)}`));
}

export async function iniciarSessao(c: Conexao, id: string) {
  await openwa(c, `/sessions/${encodeURIComponent(id)}/start`, { method: "POST" });
}

/** QR em data URL, ou null quando a sessão não está esperando leitura. */
export async function qrSessao(c: Conexao, id: string): Promise<string | null> {
  try {
    const r = await openwa<{ qrCode?: string }>(c, `/sessions/${encodeURIComponent(id)}/qr`);
    return typeof r.qrCode === "string" && r.qrCode.startsWith("data:image/") ? r.qrCode : null;
  } catch {
    return null;
  }
}

export async function enviarTextoPara(c: Conexao, sessaoId: string, numero: string, mensagem: string) {
  const r = await openwa<{ messageId?: string }>(c, `/sessions/${encodeURIComponent(sessaoId)}/messages/send-text`, {
    method: "POST",
    body: JSON.stringify({ chatId: `${numero}@c.us`, text: mensagem.slice(0, 4096) }),
  });
  return { messageId: r.messageId ?? null };
}

/**
 * Envia uma mensagem automática com a configuração salva. Não faz nada quando o envio está desligado ou incompleto,
 * para que os gatilhos possam chamar sem checar antes.
 */
export async function enviarTexto(telefone: string, mensagem: string): Promise<{ ignorado: true; motivo: string } | { ignorado: false; messageId: string | null }> {
  const { chave, preferencias: p } = await getConfigWhatsApp();
  if (!p.ativo) return { ignorado: true, motivo: "envio desligado" };
  if (!chave || !p.url || !p.sessaoId) return { ignorado: true, motivo: "configuração incompleta" };
  const numero = normalizarNumero(telefone, p.ddiPadrao);
  if (!numero) return { ignorado: true, motivo: "número inválido" };
  const texto = p.assinatura ? `${mensagem}\n\n${p.assinatura}` : mensagem;
  const r = await enviarTextoPara({ url: p.url, chave }, p.sessaoId, numero, texto);
  return { ignorado: false, messageId: r.messageId };
}
