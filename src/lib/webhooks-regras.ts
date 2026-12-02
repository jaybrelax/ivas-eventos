import { isIP } from "node:net";

export type FuncaoWebhook = "lista_participantes" | "nova_inscricao";
export type WebhookPrivado = { id: string; nome: string; funcao: FuncaoWebhook; url: string; ativo: boolean; segredo?: string };
export type WebhookPublico = Omit<WebhookPrivado, "segredo"> & { temSegredo: boolean };
export type TentativaWebhook = {
  id: string; webhookId: string; webhookNome: string; funcao: FuncaoWebhook; criadoEm: string;
  ok: boolean; status: number | null; erro: string | null; eventoId: string | null; usuarioId: string | null;
};
export type PayloadInscricaoWebhook = { nome: string; telefone: string | null; titulo_evento: string; evento_id: string; forma_pagamento: string | null; creditos: number };

export function validarUrlWebhook(valor: string): string | null {
  try {
    const u = new URL(valor.trim());
    if (u.protocol !== "https:") return "Use uma URL HTTPS.";
    if (!u.hostname || u.username || u.password) return "Informe uma URL HTTPS válida, sem credenciais.";
    const host = u.hostname.toLowerCase().replace(/^\[|\]$/g, "");
    if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal") || host.endsWith(".test")) return "Endereços locais não são permitidos.";
    if (isIP(host) && !ipPublico(host)) return "O endpoint não pode apontar para um endereço privado ou reservado.";
    return null;
  } catch { return "Informe uma URL válida."; }
}

export function ipPublico(ip: string): boolean {
  if (isIP(ip) === 4) {
    const [a, b, c] = ip.split(".").map(Number);
    return !(a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && (b === 0 || b === 168)) || (a === 198 && (b === 18 || b === 19 || b === 51 && c === 100)) || (a === 203 && b === 0 && c === 113));
  }
  if (isIP(ip) === 6) {
    const norm = ip.toLowerCase();
    // Global unicast (2000::/3); bloqueia loopback, ULA, link-local e IPv4-mapped.
    return /^2[0-9a-f][0-9a-f:]*$|^3[0-9a-f][0-9a-f:]*$/.test(norm) && !norm.includes("ffff:");
  }
  return false;
}

export function webhooksPublicos(lista: WebhookPrivado[]): WebhookPublico[] {
  return lista.map(({ segredo, ...h }) => ({ ...h, temSegredo: !!segredo }));
}

export function serializarWebhooks(lista: WebhookPrivado[]): string { return JSON.stringify(lista); }

export function lerWebhooksSerializados(texto: string | null | undefined): WebhookPrivado[] {
  try { const dado: unknown = JSON.parse(texto || "[]"); return Array.isArray(dado) ? dado as WebhookPrivado[] : []; } catch { return []; }
}

export function montarPayloadInscricaoWebhook(dados: {
  nome: string; telefone: string | null; titulo: string; eventoId: string; formaPagamento?: string | null; creditos?: number;
}): PayloadInscricaoWebhook {
  return { nome: dados.nome, telefone: dados.telefone, titulo_evento: dados.titulo, evento_id: dados.eventoId, forma_pagamento: dados.formaPagamento ?? null, creditos: dados.creditos ?? 0 };
}

/** Integração externa é secundária: converte qualquer falha em resultado falso para não afetar a operação principal. */
export async function tentarWebhookSemBloquear(executar: () => Promise<unknown>): Promise<boolean> {
  try { await executar(); return true; } catch { return false; }
}

export async function preservarResultadoComWebhook<T>(resultado: T, executar: () => Promise<unknown>): Promise<T> {
  await tentarWebhookSemBloquear(executar);
  return resultado;
}
