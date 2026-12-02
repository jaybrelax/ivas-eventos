import "server-only";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { ID, Query } from "node-appwrite";
import { createAdminClient } from "./appwrite";
import { DB_ID, INSTITUTO_ROW_ID, TABLES } from "./config";
import { getEvento } from "./data";
import { prefsDe } from "./usuarios";
import { ipPublico, lerWebhooksSerializados, montarPayloadInscricaoWebhook, serializarWebhooks, validarUrlWebhook, webhooksPublicos, type FuncaoWebhook, type PayloadInscricaoWebhook, type TentativaWebhook, type WebhookPrivado, type WebhookPublico } from "./webhooks-regras";

export type { FuncaoWebhook, PayloadInscricaoWebhook, TentativaWebhook, WebhookPrivado, WebhookPublico } from "./webhooks-regras";
export { validarUrlWebhook } from "./webhooks-regras";

const maximoTentativas = 50;
const lerLista = <T,>(texto: string | null | undefined): T[] => {
  try { const v: unknown = JSON.parse(texto || "[]"); return Array.isArray(v) ? v as T[] : []; } catch { return []; }
};

async function lerCampoPrivado(campo: "config_webhooks" | "config_webhook_logs"): Promise<string | null> {
  try {
    const row = await createAdminClient().tablesDB.getRow({ databaseId: DB_ID, tableId: TABLES.instituto, rowId: INSTITUTO_ROW_ID });
    return typeof row[campo] === "string" ? row[campo] as string : null;
  } catch { return null; }
}

export async function lerWebhooksPrivados(): Promise<WebhookPrivado[]> {
  return lerWebhooksSerializados(await lerCampoPrivado("config_webhooks"));
}

async function urlPublica(url: string): Promise<boolean> {
  const erro = validarUrlWebhook(url);
  if (erro) return false;
  const host = new URL(url).hostname.replace(/^\[|\]$/g, "");
  if (isIP(host)) return ipPublico(host);
  try {
    const enderecos = await lookup(host, { all: true, verbatim: true });
    return enderecos.length > 0 && enderecos.every((item) => ipPublico(item.address));
  } catch { return false; }
}

export async function listarWebhooksPublicos(): Promise<WebhookPublico[]> {
  return webhooksPublicos(await lerWebhooksPrivados());
}

export async function listarTentativasWebhook(): Promise<TentativaWebhook[]> {
  return lerLista<TentativaWebhook>(await lerCampoPrivado("config_webhook_logs")).slice(0, 30);
}

export async function gravarWebhook(dados: WebhookPrivado[]) {
  await createAdminClient().tablesDB.updateRow({ databaseId: DB_ID, tableId: TABLES.instituto, rowId: INSTITUTO_ROW_ID, data: { config_webhooks: serializarWebhooks(dados) } });
}

async function registrarTentativa(t: TentativaWebhook) {
  try {
    const logs = lerLista<TentativaWebhook>(await lerCampoPrivado("config_webhook_logs"));
    await createAdminClient().tablesDB.updateRow({ databaseId: DB_ID, tableId: TABLES.instituto, rowId: INSTITUTO_ROW_ID, data: { config_webhook_logs: JSON.stringify([t, ...logs].slice(0, maximoTentativas)) } });
  } catch (e) {
    console.error("Não foi possível registrar a tentativa de webhook:", e instanceof Error ? e.message : e);
  }
}

export async function dispararWebhook(
  webhookId: string,
  funcao: FuncaoWebhook,
  payload: PayloadInscricaoWebhook | undefined,
  refs: { eventoId?: string | null; usuarioId?: string | null } = {},
): Promise<{ ok: boolean; erro?: string }> {
  const hook = (await lerWebhooksPrivados()).find((h) => h.id === webhookId && h.ativo && h.funcao === funcao);
  if (!hook) return { ok: false, erro: "Webhook não encontrado ou desativado." };
  const attempt: TentativaWebhook = { id: ID.unique(), webhookId, webhookNome: hook.nome, funcao, criadoEm: new Date().toISOString(), ok: false, status: null, erro: null, eventoId: refs.eventoId ?? null, usuarioId: refs.usuarioId ?? null };
  try {
    if (!(await urlPublica(hook.url))) throw new Error("O endpoint não passou na validação de segurança.");
    const response = await fetch(hook.url, {
      method: "POST", redirect: "manual", signal: AbortSignal.timeout(10_000),
      headers: { ...(payload ? { "content-type": "application/json" } : {}), ...(hook.segredo ? { authorization: `Bearer ${hook.segredo}` } : {}) },
      ...(payload ? { body: JSON.stringify(payload) } : {}),
    });
    attempt.status = response.status;
    if (!response.ok) throw new Error(`Endpoint respondeu HTTP ${response.status}.`);
    attempt.ok = true;
  } catch (e) {
    attempt.erro = attempt.status ? `Endpoint respondeu HTTP ${attempt.status}.` : e instanceof Error && e.name === "TimeoutError" ? "Tempo limite de conexão excedido." : "Falha de conexão com o endpoint.";
  }
  await registrarTentativa(attempt);
  return attempt.ok ? { ok: true } : { ok: false, erro: attempt.erro ?? "Falha ao enviar webhook." };
}

export async function dispararWebhooksAtivos(funcao: FuncaoWebhook, payload?: PayloadInscricaoWebhook, refs: { eventoId?: string | null; usuarioId?: string | null } = {}) {
  const hooks = (await lerWebhooksPrivados()).filter((h) => h.ativo && h.funcao === funcao);
  const resultados = [];
  for (const h of hooks) resultados.push(await dispararWebhook(h.id, funcao, payload, refs));
  return resultados;
}

export async function payloadParaInscricao(eventoId: string, usuarioId: string, nome: string): Promise<PayloadInscricaoWebhook | null> {
  const { users } = createAdminClient();
  const [evento, inscricoes, prefs] = await Promise.all([
    getEvento(eventoId),
    createAdminClient().tablesDB.listRows({ databaseId: DB_ID, tableId: TABLES.inscricoes, queries: [Query.equal("evento_id", eventoId), Query.equal("usuario_id", usuarioId), Query.limit(1)] }).catch(() => ({ rows: [] })),
    users.getPrefs({ userId: usuarioId }).catch(() => ({})),
  ]);
  if (!evento) return null;
  const row = inscricoes.rows[0] as Record<string, unknown> | undefined;
  const pagamento = row?.pagamento === "credito" ? "pacote" : typeof row?.forma_pagamento === "string" ? row.forma_pagamento : null;
  const p = prefsDe(prefs);
  return montarPayloadInscricaoWebhook({ nome, telefone: p.telefone, titulo: evento.titulo, eventoId: evento.$id, formaPagamento: pagamento, creditos: pagamento === "pacote" || row?.pagamento === "credito" ? 1 : 0 });
}

export async function reexecutarTentativaWebhook(tentativaId: string): Promise<{ ok: boolean; erro?: string }> {
  const tentativa = lerLista<TentativaWebhook>(await lerCampoPrivado("config_webhook_logs")).find((t) => t.id === tentativaId);
  if (!tentativa || tentativa.ok) return { ok: false, erro: "Tentativa não encontrada ou já concluída." };
  let payload: PayloadInscricaoWebhook | undefined;
  if (tentativa.funcao === "nova_inscricao") {
    if (!tentativa.eventoId || !tentativa.usuarioId) return { ok: false, erro: "Não foi possível localizar os dados para reenvio." };
    const { users } = createAdminClient();
    const user = await users.get({ userId: tentativa.usuarioId }).catch(() => null);
    if (!user) return { ok: false, erro: "Participante não encontrado para reenvio." };
    payload = (await payloadParaInscricao(tentativa.eventoId, tentativa.usuarioId, user.name || user.email)) ?? undefined;
    if (!payload) return { ok: false, erro: "Evento não encontrado para reenvio." };
  }
  return dispararWebhook(tentativa.webhookId, tentativa.funcao, payload, { eventoId: tentativa.eventoId, usuarioId: tentativa.usuarioId });
}

