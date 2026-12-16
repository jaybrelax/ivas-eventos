import "server-only";
import { cache } from "react";
import { createHash } from "node:crypto";
import { AppwriteException, ID, Query } from "node-appwrite";
import { createAdminClient } from "./appwrite";
import { COMPROVANTES_BUCKET_ID, DB_ID, TABLES } from "./config";
import {
  bloqueioCancelarPacote, bloqueioCessao, bloqueioEditarSituacao, calcularSaldo, consomeCredito, creditosParaRemover, debitaCreditoRitual, ehDebito, equipeEscaladaNoRitual, ehDebitoPresenca, exigeContribuicaoReuniao, ordemDeUso,
  limiteCessao, ordemDoCredito, podeReceberCredito, rotuloCredito, situacaoDoCredito, transicaoPacote, travaOrfa, type SaldoCredito,
} from "./creditos-regras";
import { getInstituto, listar, listarEventos, listarTipos, simples } from "./data";
import { lerPreferenciasCreditos } from "./creditos-preferencias";
import { guardioesDaReuniao, inicioDe } from "./guarnicao";
import { arquivos } from "./arquivos";
import { agendarWhatsApp, valoresDoPacote } from "./whatsapp-notificar";
import type {
  AcaoMovimento, Candidatura, Credito, Evento, Inscricao, MovimentoCredito, Pacote, PlanoPacote, SituacaoCredito, SituacaoPagamento, TipoEvento,
} from "./types";

/**
 * Pacotes de créditos. O Pacote é a compra (financeiro); o controle real é por Crédito: cada unidade tem
 * dono (titular), situação e histórico próprios. Este módulo NÃO importa `inscricoes.ts` (é o contrário:
 * `inscricoes.ts` chama daqui), então fala direto com a tabela de inscrições.
 *
 * Consumo sem duas pessoas gastarem o mesmo crédito: a coluna `creditos.trava` (1 = livre) é decrementada com
 * mínimo 0, operação atômica no Appwrite — só um consumo vence. Uma inscrição não gasta dois créditos: depois de
 * gravar, relê a inscrição e devolve o crédito se outro consumo gravou por cima.
 */

export type ResultadoCredito = { ok?: string; erro?: string };

const T = TABLES;
/** Quantos pacotes aguardando pagamento a mesma pessoa pode ter ao mesmo tempo (evita lixo de testes e abuso). */
export const MAX_PACOTES_ABERTOS = 3;

const naoExiste = (e: unknown) => e instanceof AppwriteException && e.code === 404;
const db = () => createAdminClient().tablesDB;

async function lerLinha<R>(tableId: string, rowId: string): Promise<R | null> {
  try {
    return simples<R>(await db().getRow({ databaseId: DB_ID, tableId, rowId }));
  } catch (e) {
    if (naoExiste(e)) return null;
    throw e;
  }
}

async function gravar(tableId: string, rowId: string, data: Record<string, unknown>) {
  await db().updateRow({ databaseId: DB_ID, tableId, rowId, data });
}

/** Lista todas as linhas (de 500 em 500), sem o teto de 1000 do `listar`. */
async function listarTodos<R extends { $id: string }>(tableId: string, queries: string[] = []): Promise<R[]> {
  const todos: R[] = [];
  let depois: string | null = null;
  for (;;) {
    const lote: R[] = simples<R[]>((await db().listRows({
      databaseId: DB_ID, tableId, queries: [Query.limit(500), ...queries, ...(depois ? [Query.cursorAfter(depois)] : [])],
    })).rows);
    todos.push(...lote);
    if (lote.length < 500) return todos;
    depois = lote[lote.length - 1].$id;
  }
}

let avisado = false;
type NovoMovimento = {
  acao: AcaoMovimento; usuario_id: string; por: string;
  credito_id?: string | null; pacote_id?: string | null; evento_id?: string | null; inscricao_id?: string | null; candidatura_id?: string | null;
  de_usuario?: string | null; para_usuario?: string | null; observacao?: string | null;
};
/** Histórico auditável (RN006). Nunca derruba a ação principal. */
async function registrarMovimento(m: NovoMovimento) {
  try {
    await db().createRow({
      databaseId: DB_ID, tableId: T.movimentosCredito, rowId: ID.unique(),
      data: { credito_id: null, pacote_id: null, evento_id: null, inscricao_id: null, de_usuario: null, para_usuario: null, observacao: null, ...m },
    });
  } catch (e) {
    if (!avisado) {
      avisado = true;
      console.warn("Histórico de créditos indisponível (rode scripts/migrar-creditos.mjs):", e instanceof Error ? e.message : e);
    }
  }
}

/** Tipos de evento lidos uma vez por requisição (várias funções daqui precisam deles na mesma página). */
const tiposDaRequisicao = cache(() => listarTipos());

async function eventosETipos(ids: string[]) {
  const unicos = [...new Set(ids)];
  const eventos: Evento[] = [];
  for (let i = 0; i < unicos.length; i += 100) eventos.push(...(await listarEventos({ ids: unicos.slice(i, i + 100) })));
  const tipos = await tiposDaRequisicao();
  return { eventoPorId: new Map(eventos.map((e) => [e.$id, e])), tipoPorId: new Map<string, TipoEvento>(tipos.map((t) => [t.$id, t])) };
}

// ---------------------------------------------------------------------------------------------------------------
// Catálogo
// ---------------------------------------------------------------------------------------------------------------

export async function listarPlanos(apenasAtivos = false) {
  const q = [Query.orderAsc("ordem"), Query.orderAsc("nome")];
  if (apenasAtivos) q.push(Query.equal("ativo", true));
  return listar<PlanoPacote>(T.planosPacote, q);
}

// ---------------------------------------------------------------------------------------------------------------
// Pacotes (a compra) e seus créditos
// ---------------------------------------------------------------------------------------------------------------

type DadosPacote = {
  usuarioId: string; planoId: string | null; nome: string; quantidade: number; valor: number | null;
  origem: "participante" | "equipe"; criadoPor: string; observacao?: string | null;
};

/** Nome registrado do pacote: o nome do pacote + as 3 primeiras letras do mês atual em caixa alta (ex.: "PACK 4 DEZ"). */
export function nomeRegistradoPacote(nome: string, agora = new Date()): string {
  const mes = new Intl.DateTimeFormat("pt-BR", { month: "short", timeZone: "America/Sao_Paulo" }).format(agora).replace(".", "").slice(0, 3).toUpperCase();
  return `${nome.trim()} ${mes}`.slice(0, 80);
}

/** Cria o pacote e um crédito por unidade. Se algo falha no meio, desfaz tudo (nada fica pela metade). */
async function criarPacote(d: DadosPacote, situacao: "pendente" | "informado" | "pago", comprovanteFileId: string | null = null) {
  const agora = new Date();
  const pago = situacao === "pago";
  const pacoteId = ID.unique();
  await db().createRow({
    databaseId: DB_ID, tableId: T.pacotes, rowId: pacoteId,
    data: {
      usuario_id: d.usuarioId, plano_id: d.planoId, nome: nomeRegistradoPacote(d.nome, agora), quantidade: d.quantidade, valor: d.valor,
      situacao, origem: d.origem, comprovante_file_id: comprovanteFileId,
      informado_em: situacao === "informado" ? agora.toISOString() : null,
      pago_em: pago ? agora.toISOString() : null, confirmado_por: pago ? d.criadoPor : null,
      criado_por: d.criadoPor, observacao: d.observacao ?? null,
    },
  });
  const criados: string[] = [];
  try {
    for (let n = 1; n <= d.quantidade; n += 10) {
      const lote = Array.from({ length: Math.min(10, d.quantidade - n + 1) }, (_, k) => n + k);
      await Promise.all(lote.map(async (numero) => {
        const id = ID.unique();
        await db().createRow({
          databaseId: DB_ID, tableId: T.creditos, rowId: id,
          data: {
            pacote_id: pacoteId, numero, comprador_id: d.usuarioId, titular_id: d.usuarioId,
            situacao: pago ? "disponivel" : "bloqueado", ordem: pago ? ordemDoCredito(agora.getTime(), numero) : null, trava: 1,
          },
        });
        criados.push(id);
      }));
    }
  } catch (e) {
    await Promise.allSettled(criados.map((id) => db().deleteRow({ databaseId: DB_ID, tableId: T.creditos, rowId: id })));
    await db().deleteRow({ databaseId: DB_ID, tableId: T.pacotes, rowId: pacoteId }).catch(() => {});
    throw e;
  }
  return pacoteId;
}

/** O participante compra um pacote do catálogo e informa que pagou (Pix); a equipe confirma. Os créditos ficam bloqueados até lá (RN008). */
export async function comprarPacote(usuarioId: string, planoId: string, comprovanteFileId: string | null): Promise<ResultadoCredito & { pacoteId?: string }> {
  const plano = await lerLinha<PlanoPacote>(T.planosPacote, planoId);
  if (!plano || !plano.ativo) return { erro: "Este pacote não está disponível." };
  const abertos = await listar<Pacote>(T.pacotes, [Query.equal("usuario_id", usuarioId), Query.equal("situacao", ["pendente", "informado"])]);
  if (abertos.length >= MAX_PACOTES_ABERTOS) {
    return { erro: "Você já tem pacotes aguardando confirmação. Espere a coordenação confirmar o pagamento antes de comprar outro." };
  }
  // Preferência da coordenação: com comprovante anexado, o pacote já nasce pago e libera os créditos
  const liberar = !!comprovanteFileId && lerPreferenciasCreditos(await getInstituto()).liberarComComprovante;
  const pacoteId = await criarPacote(
    { usuarioId, planoId: plano.$id, nome: plano.nome, quantidade: plano.quantidade, valor: plano.valor, origem: "participante", criadoPor: usuarioId },
    liberar ? "pago" : "informado", comprovanteFileId,
  );
  // Um movimento só: a compra já nasce com o pagamento informado (ou liberado pelo comprovante)
  await registrarMovimento({ acao: "compra", usuario_id: usuarioId, pacote_id: pacoteId, por: usuarioId, observacao: `${plano.nome} · ${plano.quantidade} créditos · ${liberar ? "liberado automaticamente com comprovante" : "pagamento informado"}` });
  agendarWhatsApp(liberar ? "pacote_confirmado" : "pacote_pedido", usuarioId, valoresDoPacote(plano));
  if (liberar) {
    await quitarDebitosSePreferido(usuarioId, usuarioId, "quitarDebitosNaCompra");
    await aplicarEmInscricoesFuturas(usuarioId, usuarioId);
    return { ok: "Comprovante recebido! Seus créditos já estão disponíveis.", pacoteId };
  }
  return { ok: "Pagamento informado! Quando a coordenação confirmar, seus créditos ficam disponíveis.", pacoteId };
}

/** A equipe lança um pacote para alguém (venda feita fora do app). `pago` já libera os créditos. */
export async function lancarPacote(
  porId: string, usuarioId: string,
  dados: { planoId: string | null; nome: string; quantidade: number; valor: number | null; observacao?: string | null; comprovanteFileId?: string | null },
  pago: boolean,
): Promise<ResultadoCredito & { pacoteId?: string }> {
  const pacoteId = await criarPacote(
    { usuarioId, planoId: dados.planoId, nome: dados.nome, quantidade: dados.quantidade, valor: dados.valor, origem: "equipe", criadoPor: porId, observacao: dados.observacao },
    pago ? "pago" : "pendente", dados.comprovanteFileId ?? null,
  );
  // Um movimento só: a situação do pagamento vai na observação (sem "pacote_confirmado" no mesmo instante)
  await registrarMovimento({
    acao: "compra", usuario_id: usuarioId, pacote_id: pacoteId, por: porId,
    observacao: `${dados.nome} · ${dados.quantidade} créditos (lançado pela equipe, ${pago ? "pago" : "aguardando pagamento"})`,
  });
  if (pago) {
    agendarWhatsApp("pacote_confirmado", usuarioId, valoresDoPacote(dados));
    await quitarDebitosSePreferido(usuarioId, porId, "quitarDebitosNaCompra");
    await aplicarEmInscricoesFuturas(usuarioId, porId);
  }
  return { ok: pago ? "Pacote lançado e créditos liberados." : "Pacote lançado. Os créditos ficam bloqueados até a confirmação do pagamento.", pacoteId };
}

/** A equipe confirma o pagamento: os créditos do pacote ficam disponíveis. */
export async function confirmarPacote(porId: string, pacoteId: string): Promise<ResultadoCredito> {
  const pacote = await lerLinha<Pacote>(T.pacotes, pacoteId);
  if (!pacote) return { erro: "Pacote não encontrado." };
  const bloqueio = transicaoPacote(pacote.situacao, "pago");
  if (bloqueio) return { erro: bloqueio };
  const agora = new Date();
  await gravar(T.pacotes, pacoteId, { situacao: "pago", pago_em: agora.toISOString(), confirmado_por: porId });
  const creditos = await listarTodos<Credito>(T.creditos, [Query.equal("pacote_id", pacoteId)]);
  await Promise.all(
    creditos.filter((c) => c.situacao === "bloqueado").map((c) =>
      gravar(T.creditos, c.$id, { situacao: "disponivel", ordem: ordemDoCredito(agora.getTime(), c.numero), trava: 1 })),
  );
  await registrarMovimento({ acao: "pacote_confirmado", usuario_id: pacote.usuario_id, pacote_id: pacoteId, por: porId });
  agendarWhatsApp("pacote_confirmado", pacote.usuario_id, valoresDoPacote(pacote));
  await quitarDebitosSePreferido(pacote.usuario_id, porId, "quitarDebitosNaCompra");
  await aplicarEmInscricoesFuturas(pacote.usuario_id, porId);
  return { ok: "Pagamento confirmado: os créditos já estão disponíveis." };
}

/** Cancela o pacote (e seus créditos) se nenhum crédito foi usado nem cedido. */
export async function cancelarPacote(porId: string, pacoteId: string): Promise<ResultadoCredito> {
  const pacote = await lerLinha<Pacote>(T.pacotes, pacoteId);
  if (!pacote) return { erro: "Pacote não encontrado." };
  const creditos = await listarTodos<Credito>(T.creditos, [Query.equal("pacote_id", pacoteId)]);
  const bloqueio = transicaoPacote(pacote.situacao, "cancelado") ?? bloqueioCancelarPacote(creditos);
  if (bloqueio) return { erro: bloqueio };
  await Promise.all(creditos.filter((c) => c.situacao !== "cancelado").map((c) => gravar(T.creditos, c.$id, { situacao: "cancelado" })));
  await gravar(T.pacotes, pacoteId, { situacao: "cancelado" });
  await registrarMovimento({ acao: "pacote_cancelado", usuario_id: pacote.usuario_id, pacote_id: pacoteId, por: porId });
  return { ok: "Pacote cancelado." };
}

// ---------------------------------------------------------------------------------------------------------------
// Consumo e devolução (1 crédito = 1 participação)
// ---------------------------------------------------------------------------------------------------------------

export type ResultadoConsumo = { ok: true; creditoId: string; rotulo: string } | { ok: false; erro: string; semCredito?: boolean };

/**
 * Trava o crédito de forma atômica: decrementa `trava` de 1 para 0 com mínimo 0. Se dois processos tentam ao mesmo
 * tempo, o Appwrite aceita só um e recusa o outro ("reached the minimum value"). Testado: 10 tentativas
 * simultâneas, exatamente 1 vence.
 */
async function travar(creditoId: string): Promise<boolean> {
  try {
    await db().decrementRowColumn({ databaseId: DB_ID, tableId: T.creditos, rowId: creditoId, column: "trava", value: 1, min: 0 });
    return true;
  } catch (e) {
    if (e instanceof AppwriteException && (e.code === 400 || e.code === 409)) return false;
    throw e;
  }
}

async function soltar(creditoId: string) {
  await gravar(T.creditos, creditoId, { trava: 1 });
}

/** Onde o crédito é gasto: uma inscrição de ritual ou a presença numa reunião. */
type AlvoCredito = {
  tipo: "inscricao" | "candidatura"; id: string; usuarioId: string; eventoId: string;
  /** Grava o crédito no registro (inscrição ou presença). */
  gravarCredito: (creditoId: string) => Promise<void>;
  /** Lê o crédito que o registro está usando agora. */
  creditoGravado: () => Promise<string | null>;
};

/** Núcleo do consumo: FIFO, trava atômica, desfaz se o registro não gravar e confere se outra chamada não gravou por cima. */
async function consumirCreditoPara(alvo: AlvoCredito, porId: string, acao: "uso" | "quitacao_debito", observacao: string | null): Promise<ResultadoConsumo> {
  const ligacao = alvo.tipo === "inscricao" ? { inscricao_id: alvo.id } : { candidatura_id: alvo.id };
  const candidatos = ordemDeUso(await listarTodos<Credito>(T.creditos, [Query.equal("titular_id", alvo.usuarioId), Query.equal("situacao", "disponivel")]));
  const liberar = { situacao: "disponivel", evento_id: null, inscricao_id: null, ...(alvo.tipo === "candidatura" ? { candidatura_id: null } : {}), utilizado_em: null, trava: 1 };
  let tentativas = 0;
  for (const c of candidatos) {
    if (++tentativas > 8) break;
    // Trava abandonada por uma queda no meio de um consumo antigo: destrava antes de tentar
    if (travaOrfa(c, Date.now())) await soltar(c.$id);
    if (!(await travar(c.$id))) continue;
    try {
      // Com a trava em mãos, confere que o crédito continua disponível e do mesmo dono (pode ter sido cedido agora há pouco)
      const atual = await lerLinha<Credito>(T.creditos, c.$id);
      if (!atual || atual.situacao !== "disponivel" || atual.titular_id !== alvo.usuarioId) { await soltar(c.$id); continue; }
      await gravar(T.creditos, c.$id, { situacao: "utilizado", evento_id: alvo.eventoId, ...ligacao, utilizado_em: new Date().toISOString() });
      try {
        await alvo.gravarCredito(c.$id);
      } catch (e) {
        await gravar(T.creditos, c.$id, liberar).catch(() => {});
        throw e;
      }
    } catch (e) {
      await soltar(c.$id).catch(() => {});
      throw e;
    }
    // Duas chamadas ao mesmo tempo para o mesmo registro: a última gravação vence; a outra devolve o crédito dela
    if ((await alvo.creditoGravado()) !== c.$id) {
      await gravar(T.creditos, c.$id, liberar);
      return { ok: false, erro: alvo.tipo === "inscricao" ? "Esta inscrição já está usando um crédito." : "Esta presença já está usando um crédito." };
    }
    // O uso fica só em movimentos_credito (com inscrição/presença e evento): não duplica em historico_inscricoes
    await registrarMovimento({
      acao, usuario_id: alvo.usuarioId, credito_id: c.$id, pacote_id: c.pacote_id, evento_id: alvo.eventoId, ...ligacao, por: porId, observacao,
    });
    return { ok: true, creditoId: c.$id, rotulo: String(c.numero) };
  }
  return { ok: false, erro: "Sem crédito disponível.", semCredito: true };
}

/**
 * Gasta o crédito disponível mais antigo do dono da inscrição. A inscrição precisa estar confirmada, sem crédito e
 * com a contribuição avulsa ainda em aberto (pendente ou "na hora"). Também serve para quitar um débito de um ritual
 * passado (`acao = "quitacao_debito"`).
 */
export async function consumirCredito(inscricaoId: string, porId: string, acao: "uso" | "quitacao_debito" = "uso", observacao: string | null = null): Promise<ResultadoConsumo> {
  const insc = await lerLinha<Inscricao>(T.inscricoes, inscricaoId);
  if (!insc) return { ok: false, erro: "Inscrição não encontrada." };
  if (!podeReceberCredito(insc)) return { ok: false, erro: "Esta inscrição não pode receber crédito agora." };
  // Mestre/guardião escalado é isento: não gasta crédito
  const { eventoPorId } = await eventosETipos([insc.evento_id]);
  const evento = eventoPorId.get(insc.evento_id);
  if (evento && equipeEscaladaNoRitual(evento, insc.usuario_id)) return { ok: false, erro: "Mestre ou guardião escalado neste ritual é isento: não gasta crédito." };
  return consumirCreditoPara({
    tipo: "inscricao", id: insc.$id, usuarioId: insc.usuario_id, eventoId: insc.evento_id,
    gravarCredito: (creditoId) => gravar(T.inscricoes, insc.$id, { pagamento: "credito", valor: 0, credito_id: creditoId, pago_em: null, alterado_por: porId }),
    creditoGravado: async () => (await lerLinha<Inscricao>(T.inscricoes, insc.$id))?.credito_id ?? null,
  }, porId, acao, observacao);
}

/** Quem é da equipe escalada da reunião (mestres e guardiões escalados): não é obrigado a contribuir. */
function equipeDaReuniao(evento: Pick<Evento, "mestres" | "guardioes" | "guardioes_escalados_reuniao">): Set<string> {
  return new Set([...(evento.mestres ?? []), ...guardioesDaReuniao(evento)]);
}

/**
 * Gasta um crédito do dono da presença numa reunião (débito de presença). A reunião precisa exigir contribuição, já ter
 * começado, a presença estar confirmada e sem crédito, e a pessoa não ser da equipe escalada.
 */
export async function consumirCreditoPresenca(candidaturaId: string, porId: string, acao: "uso" | "quitacao_debito" = "quitacao_debito", observacao: string | null = null): Promise<ResultadoConsumo> {
  const cand = await lerLinha<Candidatura>(T.candidaturas, candidaturaId);
  if (!cand) return { ok: false, erro: "Presença não encontrada." };
  const { eventoPorId, tipoPorId } = await eventosETipos([cand.evento_id]);
  const evento = eventoPorId.get(cand.evento_id);
  if (!evento) return { ok: false, erro: "Evento não encontrado." };
  const pode = ehDebitoPresenca(cand, {
    equipeEscalada: equipeDaReuniao(evento).has(cand.usuario_id), exige: exigeContribuicaoReuniao(tipoPorId.get(evento.tipo_id), evento),
    inicioMs: inicioDe(evento).getTime(), agoraMs: Date.now(),
  });
  if (!pode) return { ok: false, erro: "Esta presença não pode receber crédito agora." };
  return consumirCreditoPara({
    tipo: "candidatura", id: cand.$id, usuarioId: cand.usuario_id, eventoId: cand.evento_id,
    gravarCredito: (creditoId) => gravar(T.candidaturas, cand.$id, { credito_id: creditoId, alterado_por: porId }),
    creditoGravado: async () => (await lerLinha<Candidatura>(T.candidaturas, cand.$id))?.credito_id ?? null,
  }, porId, acao, observacao);
}

/** Devolve o crédito de uma presença de reunião (cancelou, foi retirada ou a reunião mudou). */
export async function devolverCreditoPresenca(
  cand: Pick<Candidatura, "$id" | "usuario_id" | "evento_id" | "credito_id">, porId: string, observacao: string | null = null,
): Promise<boolean> {
  if (!cand.credito_id) return false;
  const credito = await lerLinha<Credito>(T.creditos, cand.credito_id);
  if (credito && credito.situacao === "utilizado" && credito.candidatura_id === cand.$id) {
    await gravar(T.creditos, credito.$id, { situacao: "disponivel", evento_id: null, inscricao_id: null, candidatura_id: null, utilizado_em: null, trava: 1 });
  }
  await gravar(T.candidaturas, cand.$id, { credito_id: null, alterado_por: porId });
  await registrarMovimento({
    acao: "devolucao", usuario_id: cand.usuario_id, credito_id: cand.credito_id, pacote_id: credito?.pacote_id ?? null,
    evento_id: cand.evento_id, candidatura_id: cand.$id, por: porId, observacao,
  });
  return true;
}

/** A coordenação dispensa a pessoa de contribuir nesta reunião: o débito some e nenhum crédito é gasto. */
export async function dispensarContribuicaoReuniao(porId: string, candidaturaId: string): Promise<ResultadoCredito> {
  const cand = await lerLinha<Candidatura>(T.candidaturas, candidaturaId);
  if (!cand) return { erro: "Presença não encontrada." };
  if (cand.credito_id) return { erro: "Esta presença já usou um crédito." };
  await gravar(T.candidaturas, cand.$id, { contribuicao_dispensada: true, alterado_por: porId });
  await registrarMovimento({
    acao: "ajuste", usuario_id: cand.usuario_id, evento_id: cand.evento_id, candidatura_id: cand.$id, por: porId, observacao: "Contribuição da reunião dispensada",
  });
  return { ok: "Contribuição dispensada." };
}

/**
 * Devolve ao pacote o crédito que a inscrição usava (RN007: cancelamento devolve o crédito). Com
 * `atualizarInscricao` (padrão), a inscrição volta a "pendente"; quem já grava a inscrição por conta própria passa `false`.
 */
export async function devolverCredito(
  insc: Pick<Inscricao, "$id" | "usuario_id" | "evento_id" | "credito_id">, porId: string, atualizarInscricao = true, observacao: string | null = null,
): Promise<boolean> {
  if (!insc.credito_id) return false;
  const credito = await lerLinha<Credito>(T.creditos, insc.credito_id);
  if (credito && credito.situacao === "utilizado" && credito.inscricao_id === insc.$id) {
    await gravar(T.creditos, credito.$id, { situacao: "disponivel", evento_id: null, inscricao_id: null, utilizado_em: null, trava: 1 });
  }
  if (atualizarInscricao) await gravar(T.inscricoes, insc.$id, { pagamento: "pendente", valor: null, credito_id: null, alterado_por: porId });
  await registrarMovimento({
    acao: "devolucao", usuario_id: insc.usuario_id, credito_id: insc.credito_id, pacote_id: credito?.pacote_id ?? null,
    evento_id: insc.evento_id, inscricao_id: insc.$id, por: porId, observacao,
  });
  return true;
}

/** Quando um evento é excluído: os créditos que ele consumiu voltam para os donos. */
export async function devolverCreditosDoEvento(eventoId: string, porId: string): Promise<number> {
  const usados = await listarTodos<Credito>(T.creditos, [Query.equal("evento_id", eventoId), Query.equal("situacao", "utilizado")]);
  for (const c of usados) {
    await gravar(T.creditos, c.$id, { situacao: "disponivel", evento_id: null, inscricao_id: null, ...(c.candidatura_id ? { candidatura_id: null } : {}), utilizado_em: null, trava: 1 });
    await registrarMovimento({
      acao: "devolucao", usuario_id: c.titular_id, credito_id: c.$id, pacote_id: c.pacote_id, evento_id: eventoId, inscricao_id: c.inscricao_id,
      ...(c.candidatura_id ? { candidatura_id: c.candidatura_id } : {}), por: porId, observacao: "Evento excluído",
    });
  }
  return usados.length;
}

/**
 * Depois que a pessoa ganha créditos (pacote confirmado), aplica nas inscrições confirmadas dos próximos rituais que
 * ainda estão com a contribuição em aberto, do ritual mais próximo para o mais distante. Débitos de rituais que já
 * aconteceram NÃO são tocados: a coordenação decide como quitar.
 */
export async function aplicarEmInscricoesFuturas(usuarioId: string, porId: string): Promise<number> {
  const abertas = (await listarTodos<Inscricao>(T.inscricoes, [
    Query.equal("usuario_id", usuarioId), Query.equal("situacao", "confirmada"), Query.equal("pagamento", ["pendente", "na_hora"]),
  ])).filter((i) => !i.credito_id);
  if (!abertas.length) return 0;
  const { eventoPorId, tipoPorId } = await eventosETipos(abertas.map((i) => i.evento_id));
  const futuras = abertas
    .flatMap((i) => {
      const e = eventoPorId.get(i.evento_id);
      return e && debitaCreditoRitual(tipoPorId.get(e.tipo_id), e) && !equipeEscaladaNoRitual(e, i.usuario_id) && inicioDe(e).getTime() > Date.now() ? [{ i, inicio: inicioDe(e).getTime() }] : [];
    })
    .sort((a, b) => a.inicio - b.inicio);
  let aplicados = 0;
  for (const { i } of futuras) {
    const r = await consumirCredito(i.$id, porId);
    if (r.ok) aplicados++;
    else if (r.semCredito) break;
  }
  return aplicados;
}

async function quitarDebitosSePreferido(
  usuarioId: string,
  porId: string,
  preferencia: "quitarDebitosNaCompra" | "quitarDebitosAoReceberCessao",
): Promise<void> {
  const preferencias = lerPreferenciasCreditos(await getInstituto());
  if (!preferencias[preferencia]) return;
  const debitos = await debitosEmAberto(usuarioId);
  for (const debito of debitos) {
    const resultado = await quitarDebito(porId, debito.inscricaoId, debito.origem);
    if (resultado.erro) break;
  }
}

/**
 * A coordenação marca a participação como paga com pacote. Serve também quando a contribuição já estava confirmada,
 * isenta ou informada: ela é reaberta e troca por 1 crédito. Sem crédito disponível, nada muda.
 */
export async function usarCreditoNaInscricao(porId: string, inscricaoId: string, exigirTitular = false): Promise<ResultadoCredito> {
  const insc = await lerLinha<Inscricao>(T.inscricoes, inscricaoId);
  if (!insc) return { erro: "Inscrição não encontrada." };
  if (exigirTitular && insc.usuario_id !== porId) return { erro: "Você só pode usar créditos nas suas próprias participações." };
  if (insc.situacao !== "confirmada") return { erro: "Só a participação confirmada pode ser paga com pacote." };
  if (insc.pagamento === "credito") return { erro: "Esta participação já está paga com pacote." };

  const reabrir = !podeReceberCredito(insc);
  if (reabrir) {
    const livres = await listar<Credito>(T.creditos, [Query.equal("titular_id", insc.usuario_id), Query.equal("situacao", "disponivel"), Query.limit(1)]);
    if (!livres.length) return { erro: "Esta pessoa não tem crédito de pacote disponível." };
    await gravar(T.inscricoes, insc.$id, {
      pagamento: "pendente", valor: null, pago_em: null, alterado_por: porId,
      ...(insc.usou_pacote ? { usou_pacote: false, observacao: null } : {}),
      ...(insc.forma_pagamento ? { forma_pagamento: null } : {}),
    });
  }
  const antes = { pagamento: insc.pagamento, valor: insc.valor ?? null, pago_em: insc.pago_em ?? null, usou_pacote: !!insc.usou_pacote, observacao: insc.observacao ?? null, ...(insc.forma_pagamento ? { forma_pagamento: insc.forma_pagamento } : {}) };
  const r = await consumirCredito(inscricaoId, porId, "uso", reabrir ? `Trocou a contribuição (${antes.pagamento}) por crédito de pacote` : null);
  if (r.ok) return { ok: "Participação paga com 1 crédito do pacote." };
  // Não conseguiu usar o crédito: volta a contribuição como estava
  if (reabrir) await gravar(T.inscricoes, insc.$id, { ...antes, alterado_por: porId }).catch(() => {});
  return { erro: r.semCredito ? "Esta pessoa não tem crédito de pacote disponível." : r.erro };
}

/** Gasta um crédito para quitar um débito, conforme a origem (inscrição de ritual ou presença de reunião). */
function consumirParaDebito(origem: OrigemDebito, id: string, porId: string, observacao: string | null = null) {
  return origem === "candidatura" ? consumirCreditoPresenca(id, porId, "quitacao_debito", observacao) : consumirCredito(id, porId, "quitacao_debito", observacao);
}

/** Quita um débito (ritual ou reunião que a pessoa já frequentou) gastando um crédito dela. */
export async function quitarDebito(porId: string, inscricaoId: string, origem: OrigemDebito = "inscricao"): Promise<ResultadoCredito> {
  const r = await consumirParaDebito(origem, inscricaoId, porId);
  if (r.ok) return { ok: "Débito quitado com um crédito." };
  return { erro: r.semCredito ? "Esta pessoa não tem crédito disponível. Lance um pacote ou confirme a contribuição avulsa." : r.erro };
}

/** O participante quita um débito dele com 1 crédito disponível do próprio saldo. */
export async function quitarDebitoProprio(usuarioId: string, inscricaoId: string, origem: OrigemDebito = "inscricao"): Promise<ResultadoCredito> {
  // Só débito em aberto da própria pessoa (confirmada, ritual já começou, sem crédito nem contribuição resolvida)
  const emAberto = await debitosEmAberto(usuarioId);
  if (!emAberto.some((d) => d.inscricaoId === inscricaoId)) return { erro: "Este débito não está mais em aberto." };
  const r = await consumirParaDebito(origem, inscricaoId, usuarioId, "Quitado pelo participante");
  if (r.ok) return { ok: "Débito quitado com 1 crédito." };
  return { erro: r.semCredito ? "Você não tem crédito disponível. Compre um pacote para quitar." : r.erro };
}

/** O participante quita todos os débitos que o saldo cobrir, dos mais recentes para os mais antigos. */
export async function quitarTodosDebitosProprios(usuarioId: string): Promise<ResultadoCredito> {
  const debitos = await debitosEmAberto(usuarioId);
  if (!debitos.length) return { erro: "Você não tem débitos em aberto." };
  let quitados = 0;
  for (const d of debitos) {
    const r = await consumirParaDebito(d.origem, d.inscricaoId, usuarioId, "Quitado pelo participante");
    if (!r.ok) break;
    quitados++;
  }
  if (!quitados) return { erro: "Você não tem crédito disponível. Compre um pacote para quitar." };
  const restantes = debitos.length - quitados;
  return { ok: `${quitados} ${quitados === 1 ? "débito quitado" : "débitos quitados"}.${restantes ? ` Faltam ${restantes}: compre um pacote para quitar.` : ""}` };
}

/** O participante quita só os débitos que marcou (até onde o saldo cobrir), na ordem em que vieram. */
export async function quitarDebitosSelecionadosProprios(usuarioId: string, itens: { id: string; origem: OrigemDebito }[]): Promise<ResultadoCredito> {
  if (!itens.length) return { erro: "Marque ao menos uma participação para quitar." };
  const emAberto = await debitosEmAberto(usuarioId);
  const abertos = new Set(emAberto.map((d) => `${d.origem}:${d.inscricaoId}`));
  const escolhidos = itens.filter((it, i) => abertos.has(`${it.origem}:${it.id}`) && itens.findIndex((o) => o.id === it.id && o.origem === it.origem) === i);
  if (!escolhidos.length) return { erro: "Estes débitos não estão mais em aberto." };
  let quitados = 0;
  for (const it of escolhidos) {
    const r = await consumirParaDebito(it.origem, it.id, usuarioId, "Quitado pelo participante");
    if (!r.ok) break;
    quitados++;
  }
  if (!quitados) return { erro: "Você não tem crédito disponível. Compre um pacote para quitar." };
  const faltaram = escolhidos.length - quitados;
  return { ok: `${quitados} ${quitados === 1 ? "débito quitado" : "débitos quitados"}.${faltaram ? ` ${faltaram} ficou sem crédito.` : ""}` };
}

// ---------------------------------------------------------------------------------------------------------------
// Saldo e débitos
// ---------------------------------------------------------------------------------------------------------------

/** De onde vem o débito: inscrição num ritual ou presença numa reunião (nesse caso `inscricaoId` guarda o id da presença). */
export type OrigemDebito = "inscricao" | "candidatura";

export type DebitoItem = {
  inscricaoId: string; usuarioId: string; eventoId: string; titulo: string; data: string; hora: string;
  ritualNumero: number | null; pagamento: SituacaoPagamento; origem: OrigemDebito;
};

/**
 * Débitos em aberto (de uma pessoa ou de todas): inscrição confirmada em ritual que já começou, sem crédito nem contribuição
 * resolvida, e presença confirmada em reunião que exige contribuição e já começou (fora da equipe escalada).
 */
export async function debitosEmAberto(usuarioIds?: string | string[]): Promise<DebitoItem[]> {
  const ids = usuarioIds === undefined ? null : [usuarioIds].flat();
  if (ids && !ids.length) return [];
  const [rituais, reunioes] = await Promise.all([debitosDeInscricao(ids), debitosDePresenca(ids)]);
  return [...rituais, ...reunioes].sort((a, b) => (b.data + b.hora).localeCompare(a.data + a.hora));
}

/** Débitos de presença nas reuniões que exigem contribuição. Derivados na leitura, como os dos rituais. */
async function debitosDePresenca(ids: string[] | null): Promise<DebitoItem[]> {
  const tipos = await tiposDaRequisicao();
  const tiposReuniao = tipos.filter((t) => t.fechado_guardioes);
  if (!tiposReuniao.length) return [];
  const agora = Date.now();
  const tipoPorId = new Map(tipos.map((t) => [t.$id, t]));
  const exigem = (await listarEventos({ tipos: tiposReuniao.map((t) => t.$id) }))
    .filter((e) => inicioDe(e).getTime() <= agora && exigeContribuicaoReuniao(tipoPorId.get(e.tipo_id), e));
  if (!exigem.length) return [];
  const eventoPorId = new Map(exigem.map((e) => [e.$id, e]));
  const donos = ids ? new Set(ids) : null;
  const eventoIds = exigem.map((e) => e.$id);
  const candidatas: Candidatura[] = [];
  for (let i = 0; i < eventoIds.length; i += 100) {
    candidatas.push(...(await listarTodos<Candidatura>(T.candidaturas, [Query.equal("evento_id", eventoIds.slice(i, i + 100)), Query.equal("situacao", "confirmada")])));
  }
  return candidatas.flatMap((c): DebitoItem[] => {
    const e = eventoPorId.get(c.evento_id);
    if (!e || (donos && !donos.has(c.usuario_id))) return [];
    if (!ehDebitoPresenca(c, { equipeEscalada: equipeDaReuniao(e).has(c.usuario_id), exige: true, inicioMs: inicioDe(e).getTime(), agoraMs: agora })) return [];
    return [{ inscricaoId: c.$id, usuarioId: c.usuario_id, eventoId: e.$id, titulo: e.titulo, data: e.data, hora: e.hora_inicio, ritualNumero: null, pagamento: "pendente", origem: "candidatura" }];
  });
}

async function debitosDeInscricao(ids: string[] | null): Promise<DebitoItem[]> {
  const candidatas: Inscricao[] = [];
  for (let i = 0; i < (ids?.length ?? 1); i += 100) {
    candidatas.push(...(await listarTodos<Inscricao>(T.inscricoes, [
      Query.equal("situacao", "confirmada"), Query.equal("pagamento", ["pendente", "na_hora"]), ...(ids ? [Query.equal("usuario_id", ids.slice(i, i + 100))] : []),
    ])).filter((x) => !x.credito_id));
  }
  if (!candidatas.length) return [];
  const { eventoPorId, tipoPorId } = await eventosETipos(candidatas.map((i) => i.evento_id));
  const agora = Date.now();
  return candidatas
    .flatMap((i): DebitoItem[] => {
      const e = eventoPorId.get(i.evento_id);
      const tipo = e ? tipoPorId.get(e.tipo_id) : undefined;
      // Mestre/guardião escalado no ritual é isento: não vira débito
      if (!e || equipeEscaladaNoRitual(e, i.usuario_id) || !ehDebito(i, debitaCreditoRitual(tipo, e), inicioDe(e).getTime(), agora)) return [];
      return [{
        inscricaoId: i.$id, usuarioId: i.usuario_id, eventoId: e.$id, titulo: e.titulo, data: e.data, hora: e.hora_inicio,
        ritualNumero: tipo?.conta_como_ritual ? e.ritual_numero_geral : null, pagamento: i.pagamento, origem: "inscricao",
      }];
    })
    .sort((a, b) => (b.data + b.hora).localeCompare(a.data + a.hora));
}

export type SaldoUsuario = SaldoCredito & { debitosLista: DebitoItem[] };

export async function saldoDoUsuario(usuarioId: string): Promise<SaldoUsuario> {
  const [creditos, debitosLista] = await Promise.all([
    listarTodos<Credito>(T.creditos, [Query.equal("titular_id", usuarioId)]),
    debitosEmAberto(usuarioId),
  ]);
  return { ...calcularSaldo(creditos, debitosLista.length), debitosLista };
}

/** Saldo de um grupo de pessoas (ex.: os inscritos de um evento), por ID. */
export async function saldosDe(usuarioIds: string[]): Promise<Map<string, SaldoCredito>> {
  const unicos = [...new Set(usuarioIds)];
  if (!unicos.length) return new Map();
  const creditos: Credito[] = [];
  for (let i = 0; i < unicos.length; i += 100) {
    creditos.push(...(await listarTodos<Credito>(T.creditos, [Query.equal("titular_id", unicos.slice(i, i + 100))])));
  }
  return agruparSaldos(creditos, await debitosEmAberto(unicos), unicos);
}

function agruparSaldos(creditos: Credito[], debitos: DebitoItem[], extras: string[] = []): Map<string, SaldoCredito> {
  const porTitular = new Map<string, Credito[]>();
  for (const c of creditos) porTitular.set(c.titular_id, [...(porTitular.get(c.titular_id) ?? []), c]);
  const debitosPor = new Map<string, number>();
  for (const d of debitos) debitosPor.set(d.usuarioId, (debitosPor.get(d.usuarioId) ?? 0) + 1);
  const resultado = new Map<string, SaldoCredito>();
  for (const id of new Set([...porTitular.keys(), ...debitosPor.keys(), ...extras])) {
    resultado.set(id, calcularSaldo(porTitular.get(id) ?? [], debitosPor.get(id) ?? 0));
  }
  return resultado;
}

/** Detalhes do pacote e da origem para cada crédito usado. */
export async function detalhesDosCreditos(creditoIds: string[]): Promise<Map<string, { rotulo: string; pacoteNome: string; recebidoDe: string | null; compradorId: string }>> {
  const unicos = [...new Set(creditoIds)];
  const detalhes = new Map<string, { rotulo: string; pacoteNome: string; recebidoDe: string | null; compradorId: string }>();
  for (let i = 0; i < unicos.length; i += 100) {
    const creditos = await listar<Credito>(T.creditos, [Query.equal("$id", unicos.slice(i, i + 100))]);
    const pacotes = new Map((await listar<Pacote>(T.pacotes, [Query.equal("$id", [...new Set(creditos.map((c) => c.pacote_id))])])).map((p) => [p.$id, p]));
    for (const c of creditos) {
      const pacote = pacotes.get(c.pacote_id);
      detalhes.set(c.$id, {
        rotulo: rotuloCredito(c.numero, pacote?.quantidade ?? c.numero),
        pacoteNome: pacote?.nome ?? "Pacote de créditos",
        recebidoDe: c.cedido_de,
        compradorId: c.comprador_id,
      });
    }
  }
  return detalhes;
}

/** "2/4" para cada crédito pedido (posição no pacote / tamanho do pacote). */
export async function rotulosDosCreditos(creditoIds: string[]): Promise<Map<string, string>> {
  return new Map([...await detalhesDosCreditos(creditoIds)].map(([id, detalhe]) => [id, detalhe.rotulo]));
}

/** Saldo de todo mundo que tem crédito ou débito (visão da equipe). */
export async function saldosDeTodos(): Promise<Map<string, SaldoCredito>> {
  return (await saldosEDebitos()).saldos;
}

/** Saldos e débitos de todo mundo com uma leitura só de créditos e uma de débitos. */
export async function saldosEDebitos(): Promise<{ saldos: Map<string, SaldoCredito>; debitos: DebitoItem[] }> {
  const [creditos, debitos] = await Promise.all([listarTodos<Credito>(T.creditos), debitosEmAberto()]);
  return { saldos: agruparSaldos(creditos, debitos), debitos };
}

/**
 * Tudo que a aba Pacotes precisa (pacotes com contagem, saldos e débitos) lendo a tabela de créditos uma vez só,
 * em vez de uma vez para cada contagem.
 */
export async function resumoGeral(): Promise<{ pacotes: PacoteResumo[]; saldos: Map<string, SaldoCredito>; debitos: DebitoItem[] }> {
  const [pacotes, creditos, debitos] = await Promise.all([
    listarTodos<Pacote>(T.pacotes, [Query.orderDesc("$createdAt")]),
    listarTodos<Credito>(T.creditos),
    debitosEmAberto(),
  ]);
  return { pacotes: resumirPacotes(pacotes, creditos), saldos: agruparSaldos(creditos, debitos), debitos };
}

/** Pacotes sem a contagem de créditos (nomes para filtros e histórico): não lê a tabela de créditos. */
export async function listarPacotes(ids?: string[]): Promise<Pacote[]> {
  if (!ids) return listarTodos<Pacote>(T.pacotes, [Query.orderDesc("$createdAt")]);
  const unicos = [...new Set(ids)];
  const lista: Pacote[] = [];
  for (let i = 0; i < unicos.length; i += 100) lista.push(...(await listar<Pacote>(T.pacotes, [Query.equal("$id", unicos.slice(i, i + 100))])));
  return lista;
}

// ---------------------------------------------------------------------------------------------------------------
// Consultas para as telas
// ---------------------------------------------------------------------------------------------------------------

export type PacoteResumo = Pacote & { disponiveis: number; bloqueados: number; utilizados: number; cedidos: number; /** Sem contar os cedidos (para a barra colorir cada crédito uma vez só). */ disponiveisProprios: number; utilizadosProprios: number };

/** Pacotes (de uma pessoa ou todos), do mais novo ao mais antigo, com a contagem dos créditos de cada um. */
export async function pacotesComResumo(usuarioId?: string): Promise<PacoteResumo[]> {
  const pacotes = await listarTodos<Pacote>(T.pacotes, [Query.orderDesc("$createdAt"), ...(usuarioId ? [Query.equal("usuario_id", usuarioId)] : [])]);
  if (!pacotes.length) return [];
  const creditos = usuarioId
    ? await listarTodos<Credito>(T.creditos, [Query.equal("comprador_id", usuarioId)])
    : await listarTodos<Credito>(T.creditos);
  return resumirPacotes(pacotes, creditos);
}

function resumirPacotes(pacotes: Pacote[], creditos: Credito[]): PacoteResumo[] {
  const porPacote = new Map<string, Credito[]>();
  for (const c of creditos) porPacote.set(c.pacote_id, [...(porPacote.get(c.pacote_id) ?? []), c]);
  return pacotes.map((p) => {
    const cs = porPacote.get(p.$id) ?? [];
    // Cada crédito conta uma vez só: os que foram cedidos a outra pessoa entram em `cedidos` e saem de disponíveis/usados/aguardando
    // (o que a outra pessoa faz com eles não muda mais o pacote de quem comprou).
    const cedido = (c: Credito) => c.situacao !== "cancelado" && c.titular_id !== c.comprador_id;
    const propriosEm = (s: Credito["situacao"]) => cs.filter((c) => c.situacao === s && !cedido(c)).length;
    return {
      ...p, disponiveis: propriosEm("disponivel"), bloqueados: propriosEm("bloqueado"), utilizados: propriosEm("utilizado"),
      disponiveisProprios: propriosEm("disponivel"), utilizadosProprios: propriosEm("utilizado"),
      cedidos: cs.filter(cedido).length,
    };
  });
}

export type CreditoItem = Credito & {
  rotulo: string; pacoteNome: string | null;
  evento: { id: string; titulo: string; data: string; ritualNumero: number | null } | null;
  /** O crédito é de outra pessoa agora (foi cedido por quem comprou). */
  cedidoParaOutro: boolean;
};

/** Créditos que a pessoa tem agora ou comprou e cedeu a outros, com o ritual onde cada um foi usado. */
export async function creditosDoUsuario(usuarioId: string): Promise<CreditoItem[]> {
  const [meus, comprados] = await Promise.all([
    listarTodos<Credito>(T.creditos, [Query.equal("titular_id", usuarioId)]),
    listarTodos<Credito>(T.creditos, [Query.equal("comprador_id", usuarioId)]),
  ]);
  return montarCreditos(usuarioId, meus, comprados);
}

/** Saldo e lista de créditos da pessoa lendo os créditos dela uma vez só (ficha e Minha conta). */
export async function creditosESaldo(usuarioId: string): Promise<{ saldo: SaldoUsuario; creditos: CreditoItem[] }> {
  const [meus, comprados, debitosLista] = await Promise.all([
    listarTodos<Credito>(T.creditos, [Query.equal("titular_id", usuarioId)]),
    listarTodos<Credito>(T.creditos, [Query.equal("comprador_id", usuarioId)]),
    debitosEmAberto(usuarioId),
  ]);
  return { saldo: { ...calcularSaldo(meus, debitosLista.length), debitosLista }, creditos: await montarCreditos(usuarioId, meus, comprados) };
}

async function montarCreditos(usuarioId: string, meus: Credito[], comprados: Credito[]): Promise<CreditoItem[]> {
  const todos = new Map<string, Credito>();
  for (const c of [...meus, ...comprados]) if (c.situacao !== "cancelado") todos.set(c.$id, c);
  const lista = [...todos.values()];
  if (!lista.length) return [];
  const [listaPacotes, { eventoPorId, tipoPorId }] = await Promise.all([
    listarPacotes(lista.map((c) => c.pacote_id)),
    eventosETipos(lista.flatMap((c) => (c.evento_id ? [c.evento_id] : []))),
  ]);
  const pacotes = new Map(listaPacotes.map((p) => [p.$id, p]));
  return lista
    .map((c): CreditoItem => {
      const e = c.evento_id ? eventoPorId.get(c.evento_id) : undefined;
      const p = pacotes.get(c.pacote_id);
      return {
        ...c, rotulo: rotuloCredito(c.numero, p?.quantidade ?? c.numero), pacoteNome: p?.nome ?? null,
        evento: e ? { id: e.$id, titulo: e.titulo, data: e.data, ritualNumero: tipoPorId.get(e.tipo_id)?.conta_como_ritual ? e.ritual_numero_geral : null } : null,
        cedidoParaOutro: c.titular_id !== usuarioId,
      };
    })
    .sort((a, b) => a.pacote_id.localeCompare(b.pacote_id) || a.numero - b.numero);
}

export type FiltroHistorico = { usuarioId?: string; eventoId?: string; pacoteId?: string; acao?: string; de?: string; ate?: string; limite?: number };

/** Quantos movimentos o histórico mostra por vez ("Mostrar mais" soma outra página). */
export const PAGINA_HISTORICO = 100;

/** Histórico dos créditos (RN006), do mais novo ao mais antigo. `de` e `ate` são datas AAAA-MM-DD (horário de Brasília). */
export async function historicoCreditos(f: FiltroHistorico = {}): Promise<MovimentoCredito[]> {
  // `acao` não tem índice no banco: com esse filtro, lê o máximo e filtra aqui
  const q = [Query.orderDesc("$createdAt"), Query.limit(f.acao ? 1000 : Math.min(f.limite ?? 300, 1000))];
  if (f.usuarioId) q.push(Query.or([Query.equal("usuario_id", f.usuarioId), Query.equal("para_usuario", f.usuarioId)]));
  if (f.eventoId) q.push(Query.equal("evento_id", f.eventoId));
  if (f.pacoteId) q.push(Query.equal("pacote_id", f.pacoteId));
  if (f.de && /^\d{4}-\d{2}-\d{2}$/.test(f.de)) q.push(Query.greaterThanEqual("$createdAt", new Date(`${f.de}T00:00:00-03:00`).toISOString()));
  if (f.ate && /^\d{4}-\d{2}-\d{2}$/.test(f.ate)) q.push(Query.lessThanEqual("$createdAt", new Date(`${f.ate}T23:59:59.999-03:00`).toISOString()));
  const todos = await listar<MovimentoCredito>(T.movimentosCredito, q);
  return f.acao ? todos.filter((m) => m.acao === f.acao).slice(0, f.limite ?? 300) : todos;
}

export type ConsumoDoCredito = {
  id: string;
  rotulo: string;
  situacao: SituacaoCredito;
  titularId: string;
  /** Do mais antigo ao mais novo: uso, devolução, cessão etc. deste crédito. */
  passos: { quando: string; acao: AcaoMovimento; evento: { id: string; titulo: string; data: string } | null; porId: string; deId: string | null; paraId: string | null; observacao: string | null }[];
};

/** Histórico de consumo de cada crédito de um pacote (uso em ritual, devolução, cessão), para o modal do pacote. */
export async function consumoDoPacote(pacoteId: string): Promise<ConsumoDoCredito[]> {
  const [creditos, pacotes, movimentos] = await Promise.all([
    listarTodos<Credito>(T.creditos, [Query.equal("pacote_id", pacoteId)]),
    listarPacotes([pacoteId]),
    historicoCreditos({ pacoteId, limite: 1000 }),
  ]);
  const ativos = creditos.filter((c) => c.situacao !== "cancelado").sort((a, b) => a.numero - b.numero);
  if (!ativos.length) return [];
  const total = pacotes[0]?.quantidade ?? Math.max(...ativos.map((c) => c.numero));
  const { eventoPorId } = await eventosETipos(movimentos.flatMap((m) => (m.credito_id && m.evento_id ? [m.evento_id] : [])));
  const relevantes: AcaoMovimento[] = ["uso", "quitacao_debito", "devolucao", "cessao", "cessao_desfeita", "ajuste"];
  return ativos.map((c) => ({
    id: c.$id,
    rotulo: rotuloCredito(c.numero, total),
    situacao: c.situacao,
    titularId: c.titular_id,
    passos: movimentos
      .filter((m) => m.credito_id === c.$id && relevantes.includes(m.acao))
      .sort((a, b) => a.$createdAt.localeCompare(b.$createdAt))
      .map((m) => {
        const e = m.evento_id ? eventoPorId.get(m.evento_id) : undefined;
        return { quando: m.$createdAt, acao: m.acao, evento: e ? { id: e.$id, titulo: e.titulo, data: e.data } : null, porId: m.por, deId: m.de_usuario, paraId: m.para_usuario, observacao: m.observacao };
      }),
  }));
}

/** Destinatários recentes de cessões feitas pelo titular atual, sem expor a lista geral de contas. */
export async function destinatariosRecentesCessao(usuarioId: string): Promise<{ id: string; nome: string; email: string }[]> {
  const movimentos = await historicoCreditos({ usuarioId, limite: 1000 });
  const ids = [...new Set(movimentos.flatMap((m) => m.acao === "cessao" && m.de_usuario === usuarioId && m.para_usuario ? [m.para_usuario] : []))].slice(0, 8);
  const { users } = createAdminClient();
  const resultados = await Promise.all(ids.map(async (id) => {
    try {
      const u = await users.get({ userId: id });
      return u.status ? { id: u.$id, nome: u.name || u.email, email: u.email } : null;
    } catch {
      return null;
    }
  }));
  return resultados.filter((u): u is { id: string; nome: string; email: string } => u !== null);
}

// ---------------------------------------------------------------------------------------------------------------
// Cessão
// ---------------------------------------------------------------------------------------------------------------

/** Conta ativa com este e-mail (para ceder crédito sem mostrar a lista de usuários). */
export async function usuarioPorEmail(email: string): Promise<{ id: string; nome: string } | null> {
  const limpo = email.trim().toLowerCase();
  if (!/^\S+@\S+\.\S+$/.test(limpo)) return null;
  const { users } = createAdminClient();
  const r = await users.list({ queries: [Query.equal("email", limpo), Query.limit(1)] });
  const u = r.users[0];
  return u && u.status ? { id: u.$id, nome: u.name || u.email } : null;
}

/**
 * Passa o crédito para outra pessoa (que passa a ser a única que pode usá-lo — RN004). Só o titular cede, e só
 * crédito disponível (RN003). A equipe não cede nem devolve créditos.
 */
export async function cederCredito(creditoId: string, deUsuarioId: string, paraUsuarioId: string, porId: string): Promise<ResultadoCredito> {
  return cederCreditos({ creditoId, quantidade: 1 }, deUsuarioId, paraUsuarioId, porId);
}

/** Uma trava compartilhada no banco serializa as cessões do mesmo doador, inclusive em instâncias diferentes. */
export async function cederCreditos(selecao: { creditoId?: string; pacoteId?: string; quantidade: number }, de: string, para: string, por: string): Promise<ResultadoCredito> {
  if (por !== de) return { erro: "Somente o titular pode ceder seus créditos." };
  if (!Number.isInteger(selecao.quantidade) || selecao.quantidade < 1 || selecao.quantidade > 100) return { erro: "Escolha de 1 a 100 créditos inteiros." };
  if (de === para) return { erro: "Você não pode ceder créditos para si mesmo." };
  const travaId = createHash("sha256").update(de).digest("hex").slice(0, 32);
  try {
    await db().createRow({ databaseId: DB_ID, tableId: "travas_cessao", rowId: travaId, data: { ativa: true } });
  } catch (e) {
    if (e instanceof AppwriteException && e.code === 409) return { erro: "Outra cessão sua está em andamento. Aguarde e tente novamente." };
    throw e;
  }
  try {
    const preferencias = lerPreferenciasCreditos(await getInstituto());
    if (!preferencias.cessaoAtiva) return { erro: "A cessão de créditos está desativada pelo Instituto." };
    const { saldo, creditos } = await creditosESaldo(de);
    const limite = limiteCessao(saldo.saldo);
    if (selecao.quantidade > limite) return { erro: `Seu saldo atual é ${saldo.saldo}. Você pode ceder no máximo ${limite} crédito(s), metade do saldo arredondada para baixo.` };
    const candidatos = creditos.filter((c) => (selecao.creditoId ? c.$id === selecao.creditoId : c.pacote_id === selecao.pacoteId) && !bloqueioCessao(c, de, para, preferencias.permitirRecessao)).sort((a, b) => a.numero - b.numero);
    if (candidatos.length < selecao.quantidade) return { erro: "Não há créditos elegíveis suficientes. Atualize a página e confira os créditos disponíveis e as regras de cessão." };
    let cedidos = 0;
    let erroCessao: string | null = null;
    for (const c of candidatos.slice(0, selecao.quantidade)) {
      const r = await transferirCredito(c.$id, de, para, por, preferencias.permitirRecessao);
      if (r.erro) {
        if (!cedidos) return r;
        erroCessao = r.erro;
        break;
      }
      cedidos++;
    }
    if (cedidos && preferencias.quitarDebitosAoReceberCessao) await quitarDebitosSePreferido(para, por, "quitarDebitosAoReceberCessao");
    return { ok: `${cedidos} crédito(s) cedido(s).${erroCessao ? ` ${erroCessao}` : ""}` };
  } finally {
    await db().deleteRow({ databaseId: DB_ID, tableId: "travas_cessao", rowId: travaId });
  }
}

async function transferirCredito(creditoId: string, deUsuarioId: string, paraUsuarioId: string, porId: string, permitirRecessao: boolean): Promise<ResultadoCredito> {
  if (!(await travar(creditoId))) return { erro: "Este crédito está sendo utilizado. Atualize a página e tente novamente." };
  try {
    const c = await lerLinha<Credito>(T.creditos, creditoId);
    if (!c) return { erro: "Crédito não encontrado." };
    const bloqueio = bloqueioCessao(c, deUsuarioId, paraUsuarioId, permitirRecessao);
    if (bloqueio) return { erro: bloqueio };
    const voltaAoDono = paraUsuarioId === c.comprador_id;
    await gravar(T.creditos, c.$id, voltaAoDono
      ? { titular_id: paraUsuarioId, cedido_de: null, cedido_em: null }
      : { titular_id: paraUsuarioId, cedido_de: c.titular_id, cedido_em: new Date().toISOString() });
    // Confere também cancelamentos do pacote durante a cessão.
    const depois = await lerLinha<Credito>(T.creditos, c.$id);
    if (depois?.situacao !== "disponivel") {
      await gravar(T.creditos, c.$id, { titular_id: c.titular_id, cedido_de: c.cedido_de ?? null, cedido_em: c.cedido_em ?? null });
      return { erro: "Este crédito deixou de estar disponível e não pode mais ser cedido." };
    }
    await registrarMovimento({
      acao: "cessao", usuario_id: c.titular_id, credito_id: c.$id, pacote_id: c.pacote_id, de_usuario: c.titular_id, para_usuario: paraUsuarioId, por: porId,
    });
    return { ok: "Crédito cedido." };
  } finally {
    if ((await lerLinha<Credito>(T.creditos, creditoId))?.situacao === "disponivel") await soltar(creditoId);
  }
}

/** Quantos pacotes e créditos (fora os cancelados) a pessoa tem: registro financeiro que impede excluir a conta. */
export async function registrosDeCredito(usuarioId: string): Promise<{ pacotes: number; creditos: number }> {
  const [pacotes, creditos] = await Promise.all([
    listarTodos<Pacote>(T.pacotes, [Query.equal("usuario_id", usuarioId)]),
    listarTodos<Credito>(T.creditos, [Query.equal("titular_id", usuarioId)]),
  ]);
  return { pacotes: pacotes.filter((p) => p.situacao !== "cancelado").length, creditos: creditos.filter((c) => c.situacao !== "cancelado").length };
}

/**
 * Edição manual de um pacote pela coordenação: muda a quantidade de créditos e/ou a situação do pagamento.
 * Reduzir remove os créditos de maior número que não foram usados nem cedidos; aumentar cria novos.
 * Sair de "pago" só é possível sem crédito usado ou cedido.
 */
export async function editarPacote(
  porId: string, pacoteId: string,
  dados: {
    quantidade: number; situacao: Pacote["situacao"]; nome: string; valor: number | null; observacao: string | null;
    /** undefined mantém o comprovante atual; null remove; um ID troca. */
    comprovanteFileId?: string | null;
  },
): Promise<ResultadoCredito> {
  const pacote = await lerLinha<Pacote>(T.pacotes, pacoteId);
  if (!pacote) return { erro: "Pacote não encontrado." };
  let creditos = await listarTodos<Credito>(T.creditos, [Query.equal("pacote_id", pacoteId)]);
  const mudouSituacao = dados.situacao !== pacote.situacao;
  const bloqueio = bloqueioEditarSituacao(pacote.situacao, dados.situacao, creditos);
  if (bloqueio) return { erro: bloqueio };
  const agora = new Date();
  const destino = situacaoDoCredito(dados.situacao);

  // Quantidade: remove ou cria créditos antes de mudar a situação
  if (dados.quantidade < creditos.length) {
    const r = creditosParaRemover(creditos, dados.quantidade);
    if ("erro" in r) return { erro: r.erro };
    await Promise.all(r.remover.map((c) => db().deleteRow({ databaseId: DB_ID, tableId: T.creditos, rowId: c.$id })));
    creditos = creditos.filter((c) => !r.remover.some((x) => x.$id === c.$id));
  } else if (dados.quantidade > creditos.length) {
    const maior = Math.max(0, ...creditos.map((c) => c.numero));
    const novos = dados.quantidade - creditos.length;
    for (let k = 1; k <= novos; k++) {
      await db().createRow({
        databaseId: DB_ID, tableId: T.creditos, rowId: ID.unique(),
        data: {
          pacote_id: pacoteId, numero: maior + k, comprador_id: pacote.usuario_id, titular_id: pacote.usuario_id,
          situacao: destino, ordem: destino === "disponivel" ? ordemDoCredito(agora.getTime(), maior + k) : null, trava: 1,
        },
      });
    }
  }

  if (mudouSituacao) {
    const lista = await listarTodos<Credito>(T.creditos, [Query.equal("pacote_id", pacoteId)]);
    await Promise.all(lista.filter((c) => c.situacao !== "utilizado" && c.situacao !== destino).map((c) =>
      gravar(T.creditos, c.$id, { situacao: destino, ordem: destino === "disponivel" ? ordemDoCredito(agora.getTime(), c.numero) : (c.ordem ?? null), trava: 1 })));
  }
  await gravar(T.pacotes, pacoteId, {
    quantidade: dados.quantidade, situacao: dados.situacao, nome: dados.nome, valor: dados.valor, observacao: dados.observacao,
    ...(dados.comprovanteFileId !== undefined ? { comprovante_file_id: dados.comprovanteFileId } : {}),
    ...(mudouSituacao ? {
      pago_em: dados.situacao === "pago" ? agora.toISOString() : null,
      confirmado_por: dados.situacao === "pago" ? porId : null,
    } : {}),
  });
  // Comprovante trocado ou removido: apaga o arquivo antigo
  if (dados.comprovanteFileId !== undefined && pacote.comprovante_file_id && pacote.comprovante_file_id !== dados.comprovanteFileId) {
    await arquivos.deleteFile({ bucketId: COMPROVANTES_BUCKET_ID, fileId: pacote.comprovante_file_id }).catch(() => {});
  }
  await registrarMovimento({
    acao: "ajuste", usuario_id: pacote.usuario_id, pacote_id: pacoteId, por: porId,
    observacao: `Pacote editado: ${dados.quantidade} créditos${mudouSituacao ? `, situação ${pacote.situacao} para ${dados.situacao}` : ""}`,
  });
  if (mudouSituacao && dados.situacao === "pago") await quitarDebitosSePreferido(pacote.usuario_id, porId, "quitarDebitosNaCompra");
  if (dados.situacao === "pago") await aplicarEmInscricoesFuturas(pacote.usuario_id, porId);
  return { ok: "Pacote atualizado." };
}

/** Exclui o pacote e seus créditos. Só sem crédito usado nem cedido. */
export async function excluirPacote(porId: string, pacoteId: string): Promise<ResultadoCredito> {
  const pacote = await lerLinha<Pacote>(T.pacotes, pacoteId);
  if (!pacote) return { erro: "Pacote não encontrado." };
  if (pacote.situacao === "pago") return { erro: "Pacote pago não pode ser excluído." };
  const creditos = await listarTodos<Credito>(T.creditos, [Query.equal("pacote_id", pacoteId)]);
  const bloqueio = bloqueioCancelarPacote(creditos);
  if (bloqueio) return { erro: bloqueio.replace("antes de cancelar", "antes de excluir") };
  await Promise.all(creditos.map((c) => db().deleteRow({ databaseId: DB_ID, tableId: T.creditos, rowId: c.$id })));
  await db().deleteRow({ databaseId: DB_ID, tableId: T.pacotes, rowId: pacoteId });
  if (pacote.comprovante_file_id) await arquivos.deleteFile({ bucketId: COMPROVANTES_BUCKET_ID, fileId: pacote.comprovante_file_id }).catch(() => {});
  await registrarMovimento({ acao: "ajuste", usuario_id: pacote.usuario_id, pacote_id: pacoteId, por: porId, observacao: `Pacote excluído: ${pacote.nome ?? "Pacote"} (${pacote.quantidade})` });
  return { ok: "Pacote excluído." };
}
