import "server-only";
import { revalidateTag } from "next/cache";

/**
 * Cache de dados no servidor (entre requisições), para o painel abrir rápido sem consultar o Appwrite
 * toda vez. Só dados compartilhados e que mudam pouco entram aqui; inscrições, doses, presença e tudo
 * o que a gestão do ritual atualiza ao vivo ficam de fora.
 *
 * A invalidação é automática: o cliente do Appwrite (appwrite.ts) avisa `dadosMudaram` a cada gravação
 * bem-sucedida. O tempo de validade é a rede de segurança para mudanças feitas por outro app (Guarnição).
 */
export const TAG_CONFIG = "config";
export const TAG_USUARIOS = "usuarios";

/** Validade máxima, em segundos, mesmo sem gravação conhecida. */
export const VALIDADE = { config: 300, usuarios: 60 } as const;

/** Tabelas cujo conteúdo entra no cache de configuração (instituto, tipos, tags, contatos, Pix). */
const TABELAS_CONFIG = new Set(["instituto", "enderecos", "telefones", "redes_sociais", "chaves_pix", "tipos_evento", "tags_evento"]);
/** Campos do instituto que não aparecem nas páginas (histórico de webhooks): gravá-los não invalida nada. */
const CAMPOS_FORA_DO_CACHE = new Set(["config_webhook_logs", "config_webhooks"]);
/** Login e tokens não mudam o cadastro. */
const ROTA_SESSAO = /\/(sessions|tokens|jwts|recovery|verification|mfa)(\/|$)/;

function invalidar(tag: string) {
  try {
    // expire 0: quem acabou de gravar já vê o dado novo na próxima leitura
    revalidateTag(tag, { expire: 0 });
  } catch (e) {
    // Fora de Server Action/Route Handler (ex.: gravação durante a renderização): vale a validade máxima
    console.warn(`[cache] não foi possível invalidar "${tag}":`, e instanceof Error ? e.message : e);
  }
}

/** Chamado pelo cliente do Appwrite depois de cada gravação (POST/PUT/PATCH/DELETE) bem-sucedida. */
export function dadosMudaram(method: string, caminho: string, params: unknown) {
  if (method.toUpperCase() === "GET") return;
  if (/\/(users|account)(\/|$)/.test(caminho)) {
    if (!ROTA_SESSAO.test(caminho)) invalidar(TAG_USUARIOS);
    return;
  }
  const tabela = caminho.match(/\/tablesdb\/[^/]+\/tables\/([^/]+)\/rows/)?.[1];
  if (!tabela || !TABELAS_CONFIG.has(tabela)) return;
  const dados = (params as { data?: Record<string, unknown> } | undefined)?.data;
  if (tabela === "instituto" && dados && typeof dados === "object" && Object.keys(dados).length && Object.keys(dados).every((k) => CAMPOS_FORA_DO_CACHE.has(k))) return;
  invalidar(TAG_CONFIG);
}
