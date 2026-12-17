import "server-only";
import { ID, Query } from "node-appwrite";
import { createAdminClient } from "./appwrite";
import { DB_ID, TABLES } from "./config";

export type AcaoHistorico =
  | "inscricao" | "inclusao" | "cancelamento" | "remocao"
  | "pagamento_informado" | "comprovante_anexado" | "pagamento_na_hora" | "pagamento_desfeito"
  | "pagamento_confirmado" | "pagamento_isento" | "pagamento_reaberto"
  | "credito_usado" | "credito_devolvido"
  | "bonus_aniversario_usado" | "bonus_aniversario_devolvido";

export type RegistroHistorico = {
  inscricao_id: string;
  evento_id: string;
  usuario_id: string;
  acao: AcaoHistorico;
  pagamento_de?: string | null;
  pagamento_para?: string | null;
  valor?: number | null;
  por: string;
};

export type HistoricoContribuicao = {
  id: string;
  inscricaoId: string;
  acao: "pagamento_confirmado" | "pagamento_isento" | "pagamento_reaberto" | "inscricao" | "inclusao";
  em: string;
  por: string;
  /** Função de quem fez a ação (guardião = monitor); só preenchida quando o usuário é conhecido. */
  porFuncao?: string | null;
  /** Quem fez a ação é a própria pessoa da inscrição. */
  porOProprio?: boolean;
  valor: number | null;
  pagamentoDe: string | null;
};

type LinhaHistorico = RegistroHistorico & { $id: string; $createdAt: string };
const ACOES_CONTRIBUICAO = new Set<AcaoHistorico>(["pagamento_confirmado", "pagamento_isento", "pagamento_reaberto", "inscricao", "inclusao"]);

/** Lê a trilha de contribuições de um evento ou participante, com o responsável por cada ação. */
export async function historicoContribuicoes(
  filtro: { eventoId: string } | { usuarioId: string },
  usuarios: Map<string, { nome: string; funcao?: string | null }>,
): Promise<Record<string, HistoricoContribuicao[]>> {
  const campo = "eventoId" in filtro ? "evento_id" : "usuario_id";
  const id = "eventoId" in filtro ? filtro.eventoId : filtro.usuarioId;
  const porInscricao: Record<string, HistoricoContribuicao[]> = {};
  const { tablesDB } = createAdminClient();
  let cursor: string | undefined;
  try {
    do {
      const { rows } = await tablesDB.listRows({
        databaseId: DB_ID, tableId: TABLES.historicoInscricoes,
        queries: [Query.equal(campo, id), Query.orderDesc("$createdAt"), Query.limit(100), ...(cursor ? [Query.cursorAfter(cursor)] : [])],
      });
      for (const row of rows as unknown as LinhaHistorico[]) {
        if (!ACOES_CONTRIBUICAO.has(row.acao)) continue;
        (porInscricao[row.inscricao_id] ??= []).push({
          id: row.$id, inscricaoId: row.inscricao_id, acao: row.acao as HistoricoContribuicao["acao"],
          em: row.$createdAt, por: usuarios.get(row.por)?.nome ?? `Usuário ${row.por}`,
          porFuncao: usuarios.get(row.por)?.funcao ?? null, porOProprio: row.por === row.usuario_id,
          valor: row.valor ?? null, pagamentoDe: row.pagamento_de ?? null,
        });
      }
      cursor = rows.length === 100 ? rows[rows.length - 1].$id : undefined;
    } while (cursor);
  } catch (e) {
    console.warn("Histórico de contribuições indisponível:", e instanceof Error ? e.message : e);
  }
  return porInscricao;
}

let avisado = false;

/**
 * Guarda uma linha no histórico das inscrições (quem fez o quê e quando). Nunca derruba a ação
 * principal: se a tabela ainda não existe (falta rodar `npm run setup`), só avisa no log uma vez.
 */
export async function registrarHistorico(r: RegistroHistorico): Promise<void> {
  try {
    const { tablesDB } = createAdminClient();
    await tablesDB.createRow({
      databaseId: DB_ID, tableId: TABLES.historicoInscricoes, rowId: ID.unique(),
      data: { pagamento_de: null, pagamento_para: null, valor: null, ...r },
    });
  } catch (e) {
    if (!avisado) {
      avisado = true;
      console.warn("Histórico de inscrições indisponível (rode npm run setup):", e instanceof Error ? e.message : e);
    }
  }
}
