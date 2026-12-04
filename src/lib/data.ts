import "server-only";
import { cache } from "react";
import { unstable_cache } from "next/cache";
import { TAG_CONFIG, VALIDADE } from "./cache-dados";
import { Query } from "node-appwrite";
import { createAdminClient } from "./appwrite";
import { DB_ID, INSTITUTO_ROW_ID, TABLES } from "./config";
import type {
  ChavePix, DadosInstituto, Endereco, Evento, Instituto, ModeloBanner, Rede, TagEvento, Telefone, TipoEvento,
} from "./types";

export const INSTITUTO_PADRAO: Instituto = {
  nome: "Instituto IVAS",
  nome_curto: "IVAS",
  logo_file_id: null,
  logo_escura_file_id: null,
  cor_primaria: "#35204f",
  cor_secundaria: "#c8a24a",
  fonte_titulo: "Cinzel",
  fonte_texto: "Montserrat",
  ritual_numero_inicial: 500,
  valor_contribuicao: null,
  guarnicao_horas_cancelamento: 4,
  guarnicao_limite_mes: 2,
  guarnicao_horas_presenca: 1,
  guarnicao_aprovacao_automatica: true,
  gestao_guardiao_ativa: true,
  gestao_guardiao_leitura_todos: false,
  gestao_guardiao_ver_dosagens: false,
  gestao_guardiao_ver_financeiro: false,
  gestao_guardiao_horas: 48,
  gestao_mestre_escopo: "escalado",
  estado: null,
  cidade: null,
  info_rituais: null,
  info_contribuicao: null,
  fonte_publica_titulo: null,
  fonte_publica_texto: null,
  tema_admin: null,
  tema_publico: null,
  config_hero_agenda: null,
};

/** Linhas do SDK vêm como instâncias de classe; os Client Components só aceitam objetos simples. */
export const simples = <T,>(v: unknown) => JSON.parse(JSON.stringify(v)) as T;

export async function listar<T>(tableId: string, queries: string[] = []): Promise<T[]> {
  const { tablesDB } = createAdminClient();
  const res = await tablesDB.listRows({
    databaseId: DB_ID,
    tableId,
    queries: [Query.limit(1000), ...queries],
  });
  return simples<T[]>(res.rows);
}

// cache(): layout e página pedem os mesmos dados na mesma requisição; busca uma vez só.
// unstable_cache: guarda entre requisições (tag "config"); falha não entra no cache (lança e cai no padrão).
const institutoEmCache = unstable_cache(async (): Promise<Partial<Instituto>> => {
  const { tablesDB } = createAdminClient();
  const row = await tablesDB.getRow({ databaseId: DB_ID, tableId: TABLES.instituto, rowId: INSTITUTO_ROW_ID });
  const configuracao = simples<Partial<Instituto>>(row);
  // Segredos e histórico de webhooks ficam disponíveis apenas por getters server-only dedicados.
  const { config_webhooks: _segredosWebhook, config_webhook_logs: _logsWebhook, ...publico } = configuracao;
  return publico;
}, ["instituto"], { tags: [TAG_CONFIG], revalidate: VALIDADE.config });

export const getInstituto = cache(async (): Promise<Instituto> => {
  try {
    return { ...INSTITUTO_PADRAO, ...(await institutoEmCache()) };
  } catch {
    return INSTITUTO_PADRAO;
  }
});

export async function listarTipos(apenasAtivos = false) {
  const q = [Query.orderAsc("ordem")];
  if (apenasAtivos) q.push(Query.equal("ativo", true));
  return listar<TipoEvento>(TABLES.tipos, q);
}

export async function listarTags(apenasAtivas = false) {
  const q = [Query.orderAsc("ordem"), Query.orderAsc("nome")];
  if (apenasAtivas) q.push(Query.equal("ativo", true));
  return listar<TagEvento>(TABLES.tags, q);
}

/**
 * Descrição completa do evento: a descrição própria e, depois, o texto de cada tag aplicada
 * (na ordem das tags). A tag complementa: vale mesmo quando o evento já tem descrição.
 */
export function descricaoComTags(descricao: string | null | undefined, ids: string[] | null | undefined, tags: Pick<TagEvento, "$id" | "descricao" | "ativo">[]): string {
  const textos = (ids ?? [])
    .map((id) => tags.find((t) => t.$id === id))
    .filter((t) => t && t.ativo && t.descricao?.trim())
    .map((t) => t!.descricao!.trim());
  return [descricao?.trim(), ...textos].filter(Boolean).join("\n\n");
}

const cadastrosEmCache = unstable_cache(async () => {
  const [enderecos, telefones, redes, pix, tipos, tags] = await Promise.all([
    listar<Endereco>(TABLES.enderecos, [Query.orderDesc("padrao"), Query.orderAsc("apelido")]),
    listar<Telefone>(TABLES.telefones, [Query.orderDesc("padrao")]),
    listar<Rede>(TABLES.redes),
    listar<ChavePix>(TABLES.pix, [Query.orderDesc("padrao")]),
    listarTipos(),
    listarTags(),
  ]);
  return { enderecos, telefones, redes, pix, tipos, tags };
}, ["cadastros-instituto"], { tags: [TAG_CONFIG], revalidate: VALIDADE.config });

export const getDadosInstituto = cache(async (): Promise<DadosInstituto> => {
  const [instituto, cadastros] = await Promise.all([getInstituto(), cadastrosEmCache()]);
  return { instituto, ...cadastros };
});

export type FiltroEventos = {
  inicio?: string;
  fim?: string;
  tipos?: string[];
  apenasDestaque?: boolean;
  ids?: string[];
  apenasBanner?: boolean;
};

export async function listarEventos(f: FiltroEventos = {}) {
  const q = [Query.orderAsc("data"), Query.orderAsc("hora_inicio")];
  if (f.inicio) q.push(Query.greaterThanEqual("data", f.inicio));
  if (f.fim) q.push(Query.lessThanEqual("data", f.fim));
  if (f.tipos?.length) q.push(Query.equal("tipo_id", f.tipos));
  if (f.apenasDestaque) q.push(Query.equal("destaque", true));
  if (f.ids?.length) q.push(Query.equal("$id", f.ids));
  if (f.apenasBanner) q.push(Query.equal("mostrar_banner", true));
  return listar<Evento>(TABLES.eventos, q);
}

export async function getEvento(id: string): Promise<Evento | null> {
  const { tablesDB } = createAdminClient();
  try {
    return simples<Evento>(await tablesDB.getRow({ databaseId: DB_ID, tableId: TABLES.eventos, rowId: id }));
  } catch {
    return null;
  }
}

/** Ritual pelo número geral (o “ID” público: /ritual/525). */
export async function getEventoPorNumero(numero: number): Promise<Evento | null> {
  if (!Number.isInteger(numero) || numero < 1) return null;
  const achados = await listar<Evento>(TABLES.eventos, [Query.equal("ritual_numero_geral", numero), Query.limit(1)]);
  return achados[0] ?? null;
}

export async function listarModelos() {
  return listar<ModeloBanner>(TABLES.modelos, [Query.orderAsc("nome")]);
}

/** Evento pelo trecho da URL do app da Guarnição: número geral do ritual ou, como antes, o id do evento. */
export async function getEventoPorIdOuNumero(trecho: string): Promise<Evento | null> {
  if (/^\d{1,7}$/.test(trecho)) {
    const porNumero = await getEventoPorNumero(Number(trecho));
    if (porNumero) return porNumero;
  }
  return getEvento(trecho);
}
