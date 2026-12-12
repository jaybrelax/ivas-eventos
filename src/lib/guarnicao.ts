import "server-only";
import { ID, Query } from "node-appwrite";
import { createAdminClient } from "./appwrite";
import { DB_ID, TABLES } from "./config";
import { after } from "next/server";
import { getDadosInstituto, getInstituto, listar, listarEventos } from "./data";
import { urlRitualGuarnicao } from "./guarnicao-links";
import { enviarPush } from "./push";
import { concordar } from "./genero";
import { sinalizarMudanca } from "./tempo-real";
import { mapaUsuarios } from "./usuarios";
import { exigeContribuicaoReuniao } from "./creditos-regras";
import { hoje } from "./format";
import type { Candidatura, Evento, Sexo, TipoEvento } from "./types";

/**
 * Guarnição: guardiões se candidatam às vagas de cada ritual, por ordem de chegada.
 * - Vagas separadas por gênero (padrão 2 guardiões e 2 guardiãs).
 * - Quem chega com as vagas cheias vai para a lista de espera; quando alguém sai,
 *   o primeiro da espera entra sozinho.
 * - O guardião cancela até 4 h antes do início; o coordenador altera a qualquer momento.
 * A lista `guardioes` do evento é mantida igual às candidaturas confirmadas. Candidaturas com ordem 0 são
 * escalações diretas da coordenação e ficam confirmadas mesmo acima das vagas configuradas.
 */

export const VAGAS_PADRAO = 2;
export const HORAS_LIMITE_CANCELAMENTO = 4;
/** Reunião: horas depois do início em que o guardião ainda pode confirmar presença. */
export const HORAS_PRESENCA_PADRAO = 1;
const ATIVAS = ["confirmada", "espera"] as const;

export function vagasDe(e: Pick<Evento, "vagas_guardioes" | "vagas_guardias">): Record<Sexo, number> {
  return { masculino: e.vagas_guardioes ?? VAGAS_PADRAO, feminino: e.vagas_guardias ?? VAGAS_PADRAO };
}

/** Início do evento (data e hora são de Brasília, UTC−3). */
export function inicioDe(e: Pick<Evento, "data" | "hora_inicio">) {
  return new Date(`${e.data}T${e.hora_inicio}:00-03:00`);
}

/** Fim do prazo para confirmar presença numa reunião: o início mais `horas`. */
export function fimPrazoPresenca(e: Pick<Evento, "data" | "hora_inicio">, horas = HORAS_PRESENCA_PADRAO) {
  return new Date(inicioDe(e).getTime() + horas * 3_600_000);
}

export function prazoCancelamento(e: Pick<Evento, "data" | "hora_inicio">, horas = HORAS_LIMITE_CANCELAMENTO) {
  return new Date(inicioDe(e).getTime() - horas * 3_600_000);
}

/** Regras da guarnição definidas pela coordenação (Configurações do app da Guarnição). */
export async function regrasGuarnicao() {
  const i = await getInstituto();
  const horas = i.guarnicao_horas_cancelamento ?? HORAS_LIMITE_CANCELAMENTO;
  const limiteMes = i.guarnicao_limite_mes ?? 2;
  const horasPresenca = i.guarnicao_horas_presenca ?? HORAS_PRESENCA_PADRAO;
  return { horas: Math.max(0, horas), limiteMes: Math.max(0, limiteMes), horasPresenca: Math.max(0, horasPresenca), aprovacaoAutomatica: i.guarnicao_aprovacao_automatica !== false };
}

const MESES_NOME = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

/** Participações ativas (confirmadas ou na espera) da pessoa por mês `AAAA-MM` — para avisar do limite antes da candidatura. */
export async function participacoesPorMes(usuarioId: string): Promise<Map<string, number>> {
  const minhas = await participacoesDe(usuarioId);
  const mapa = new Map<string, number>();
  if (!minhas.length) return mapa;
  const eventos = await listarEventos({ ids: [...new Set(minhas.map((c) => c.evento_id))] });
  const mesDe = new Map(eventos.map((e) => [e.$id, e.data.slice(0, 7)]));
  for (const c of minhas) {
    const m = mesDe.get(c.evento_id);
    if (m) mapa.set(m, (mapa.get(m) ?? 0) + 1);
  }
  return mapa;
}

/** Quantas participações ativas (confirmadas ou na espera) a pessoa já tem em rituais do mês `AAAA-MM`. */
async function participacoesNoMes(usuarioId: string, mes: string, exceto: string) {
  const minhas = (await participacoesDe(usuarioId)).filter((c) => c.evento_id !== exceto);
  if (!minhas.length) return 0;
  const eventos = await listarEventos({ ids: [...new Set(minhas.map((c) => c.evento_id))] });
  const doMes = new Set(eventos.filter((e) => e.data.startsWith(mes)).map((e) => e.$id));
  return minhas.filter((c) => doMes.has(c.evento_id)).length;
}

/** Reunião: o tipo de evento fechado para guardiões. Todos os guardiões ingressam (presença), sem limite de vagas. */
export function ehReuniao(tipo: Pick<TipoEvento, "fechado_guardioes"> | undefined) {
  return !!tipo?.fechado_guardioes;
}

/** A guarnição (vagas por gênero) vale para tipos que contam como ritual e não são reunião. */
export function temGuarnicao(tipo: Pick<TipoEvento, "conta_como_ritual" | "fechado_guardioes"> | undefined, evento?: { guarnicao_ativa?: boolean | null } | null) {
  if (!tipo || tipo.fechado_guardioes) return false;
  // Tipo que não conta como ritual pode ter a guarnição ligada em um evento específico
  return tipo.conta_como_ritual || evento?.guarnicao_ativa === true;
}

/** O app da Guarnição mostra rituais (com vagas) e reuniões (com presença). */
export function temAppGuarnicao(tipo: Pick<TipoEvento, "conta_como_ritual" | "fechado_guardioes"> | undefined, evento?: { guarnicao_ativa?: boolean | null } | null) {
  return temGuarnicao(tipo, evento) || ehReuniao(tipo);
}

const base = { databaseId: DB_ID, tableId: TABLES.candidaturas };

/** Candidaturas ativas (confirmadas e em espera) de um evento, por ordem de chegada. */
export async function candidaturasDoEvento(eventoId: string) {
  return listar<Candidatura>(TABLES.candidaturas, [
    Query.equal("evento_id", eventoId),
    Query.equal("situacao", [...ATIVAS]),
    Query.orderAsc("ordem"),
  ]);
}

/** Candidaturas ativas de vários eventos (para mostrar as vagas na agenda). Com `justificadas`, inclui as ausências justificadas das reuniões. */
export async function candidaturasDosEventos(ids: string[], justificadas = false) {
  if (!ids.length) return [];
  const todas: Candidatura[] = [];
  // O Appwrite limita o tamanho de listas em Query.equal; busca em lotes.
  for (let i = 0; i < ids.length; i += 100) {
    todas.push(
      ...(await listar<Candidatura>(TABLES.candidaturas, [Query.equal("evento_id", ids.slice(i, i + 100)), Query.equal("situacao", justificadas ? [...ATIVAS, "justificada"] : [...ATIVAS])])),
    );
  }
  return todas;
}

/** Tira as presenças em reuniões: o histórico, o limite mensal e as estatísticas valem só para rituais. */
async function semReunioes(cands: Candidatura[]) {
  if (!cands.length) return cands;
  const { tipos } = await getDadosInstituto();
  const fechados = new Set(tipos.filter((tp) => ehReuniao(tp)).map((tp) => tp.$id));
  if (!fechados.size) return cands;
  const ids = [...new Set(cands.map((c) => c.evento_id))];
  const reunioes = new Set<string>();
  for (let i = 0; i < ids.length; i += 100) {
    for (const e of await listarEventos({ ids: ids.slice(i, i + 100) })) if (fechados.has(e.tipo_id)) reunioes.add(e.$id);
  }
  return cands.filter((c) => !reunioes.has(c.evento_id));
}

/** Presença de uma pessoa numa reunião, para a ficha dela. */
export type PresencaReuniao = {
  candidaturaId: string; eventoId: string; titulo: string; capa: string | null; data: string; hora: string; passado: boolean;
  situacao: "confirmada" | "espera";
  /** Como ficou a contribuição: crédito usado, dispensada, equipe (isenta), a pagar (débito) ou sem exigência. */
  contribuicao: "credito" | "dispensada" | "equipe" | "pendente" | "nao_exige";
  /** Crédito usado na presença (para mostrar a origem dele). */
  creditoId?: string | null;
  /** Função da pessoa no evento, quando é da equipe (mestre ou guardião). */
  papel: "mestre" | "guardiao" | null;
  /** Reunião (tipo fechado a guardiões) ou ritual. */
  reuniao: boolean;
  ritualNumero: number | null;
};

function papelNoEvento(e: Evento, usuarioId: string): "mestre" | "guardiao" | null {
  if ((e.mestres ?? []).includes(usuarioId)) return "mestre";
  if (guardioesDaReuniao(e).includes(usuarioId)) return "guardiao";
  return null;
}

/** Eventos em que a pessoa foi da equipe (mestre ou guardião) e que não estão em `jaListados`, para a ficha dela. */
export async function participacoesNaEquipe(usuarioId: string, jaListados: Set<string>): Promise<PresencaReuniao[]> {
  const campos = ["mestres", "guardioes", "guardioes_escalados_reuniao"] as const;
  let eventos: Evento[];
  try {
    const partes = await Promise.all(campos.map((c) => listar<Evento>(TABLES.eventos, [Query.contains(c, [usuarioId])])));
    eventos = [...new Map(partes.flat().map((e) => [e.$id, e])).values()];
  } catch {
    // Sem índice para busca em lista: varre os eventos e filtra aqui
    eventos = (await listarEventos()).filter((e) => papelNoEvento(e, usuarioId));
  }
  const { tipos } = await getDadosInstituto();
  const tipoPorId = new Map(tipos.map((t) => [t.$id, t]));
  const hj = hoje();
  return eventos.flatMap((e): PresencaReuniao[] => {
    const papel = papelNoEvento(e, usuarioId);
    if (!papel || jaListados.has(e.$id)) return [];
    const tipo = tipoPorId.get(e.tipo_id);
    return [{
      candidaturaId: `equipe-${e.$id}`, eventoId: e.$id, titulo: e.titulo, capa: e.capa_file_id, data: e.data, hora: e.hora_inicio,
      passado: e.data < hj, situacao: "confirmada", contribuicao: "equipe", papel, reuniao: ehReuniao(tipo),
      ritualNumero: tipo?.conta_como_ritual ? e.ritual_numero_geral : null,
    }];
  });
}

/** Presenças da pessoa em reuniões (tipos fechados a guardiões), da mais recente à mais antiga. */
export async function presencasEmReunioes(usuarioId: string): Promise<PresencaReuniao[]> {
  const cands = await listar<Candidatura>(TABLES.candidaturas, [Query.equal("usuario_id", usuarioId), Query.equal("situacao", [...ATIVAS])]);
  if (!cands.length) return [];
  const { tipos } = await getDadosInstituto();
  const tipoPorId = new Map(tipos.map((t) => [t.$id, t]));
  const ids = [...new Set(cands.map((c) => c.evento_id))];
  const eventos: Evento[] = [];
  for (let i = 0; i < ids.length; i += 100) eventos.push(...(await listarEventos({ ids: ids.slice(i, i + 100) })));
  const eventoPorId = new Map(eventos.map((e) => [e.$id, e]));
  const hj = hoje();
  const agora = Date.now();
  return cands
    .flatMap((c): PresencaReuniao[] => {
      const e = eventoPorId.get(c.evento_id);
      const tipo = e ? tipoPorId.get(e.tipo_id) : undefined;
      if (!e || !ehReuniao(tipo)) return [];
      const equipe = (e.mestres ?? []).includes(usuarioId) || guardioesDaReuniao(e).includes(usuarioId);
      const exige = exigeContribuicaoReuniao(tipo, e);
      const contribuicao: PresencaReuniao["contribuicao"] = c.credito_id ? "credito" : c.contribuicao_dispensada ? "dispensada" : equipe ? "equipe" : !exige ? "nao_exige" : "pendente";
      return [{
        candidaturaId: c.$id, eventoId: e.$id, titulo: e.titulo, capa: e.capa_file_id, data: e.data, hora: e.hora_inicio,
        passado: e.data < hj, situacao: c.situacao as "confirmada" | "espera", contribuicao, creditoId: c.credito_id ?? null,
        papel: papelNoEvento(e, usuarioId), reuniao: true, ritualNumero: null,
      }];
    })
    .sort((a, b) => (b.data + b.hora).localeCompare(a.data + a.hora));
}

/** Candidaturas confirmadas de um usuário em rituais (o histórico de participações). */
export async function participacoesDe(usuarioId: string) {
  return semReunioes(await listar<Candidatura>(TABLES.candidaturas, [Query.equal("usuario_id", usuarioId), Query.equal("situacao", [...ATIVAS])]));
}

/** Todas as candidaturas ativas em rituais, até 1000 (para montar o histórico de cada pessoa na página de usuários). */
export async function todasCandidaturasAtivas() {
  return semReunioes(await listar<Candidatura>(TABLES.candidaturas, [Query.equal("situacao", [...ATIVAS])]));
}

/**
 * Aplica as regras de vagas e sincroniza `evento.guardioes`:
 * confirma pela ordem de chegada até o limite de cada gênero; o que passar vai para a espera.
 * Roda depois de qualquer mudança (candidatura, cancelamento, ajuste de limite), o que também
 * resolve duas pessoas disputando a última vaga ao mesmo tempo.
 */
export async function reorganizar(evento: Evento, alteradoPor: string | null, avisarVaga = false) {
  const { tablesDB } = createAdminClient();
  const vagas = vagasDe(evento);
  const ativas = await candidaturasDoEvento(evento.$id);
  const confirmados: string[] = [];
  const promovidos: string[] = [];
  const livres: Record<Sexo, number> = { masculino: 0, feminino: 0 };
  for (const sexo of ["masculino", "feminino"] as const) {
    const fila = ativas.filter((c) => c.sexo === sexo).sort((a, b) => a.ordem - b.ordem);
    const escaladosDiretamente = fila.filter((c) => c.ordem === 0);
    const filaRegular = fila.filter((c) => c.ordem !== 0);
    for (const c of escaladosDiretamente) {
      confirmados.push(c.usuario_id);
      if (c.situacao !== "confirmada") {
        await tablesDB.updateRow({ ...base, rowId: c.$id, data: { situacao: "confirmada", alterado_por: alteradoPor } });
      }
    }
    for (const [i, c] of filaRegular.entries()) {
      const deveSer = i < vagas[sexo] ? "confirmada" : "espera";
      if (deveSer === "confirmada") confirmados.push(c.usuario_id);
      if (c.situacao !== deveSer) {
        await tablesDB.updateRow({ ...base, rowId: c.$id, data: { situacao: deveSer, alterado_por: alteradoPor } });
        // Saiu da espera porque alguém liberou a vaga: avisa a pessoa
        if (deveSer === "confirmada" && c.usuario_id !== alteradoPor) promovidos.push(c.usuario_id);
      }
    }
    livres[sexo] = Math.max(0, vagas[sexo] - filaRegular.length);
  }
  const atuais = evento.guardioes ?? [];
  if (atuais.length !== confirmados.length || atuais.some((id, i) => id !== confirmados[i])) {
    await tablesDB.updateRow({ databaseId: DB_ID, tableId: TABLES.eventos, rowId: evento.$id, data: { guardioes: confirmados } });
  }
  await sinalizarMudanca(evento.$id); // quem está com o app aberto vê a mudança na hora (antes de renderizar a resposta)
  avisarMudancas(evento, promovidos, avisarVaga ? livres : null, new Set(ativas.map((c) => c.usuario_id)));
}

const DIAS_SEMANA = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
function quandoCurto(e: Pick<Evento, "data" | "hora_inicio">) {
  const [a, m, d] = e.data.split("-").map(Number);
  return `${DIAS_SEMANA[new Date(Date.UTC(a, m - 1, d)).getUTCDay()]}, ${String(d).padStart(2, "0")}/${String(m).padStart(2, "0")} às ${e.hora_inicio}`;
}

/** Notificações (depois da resposta, sem atrasar a tela): quem saiu da espera e, se abriu vaga, os guardiões do gênero. */
function avisarMudancas(evento: Evento, promovidos: string[], livres: Record<Sexo, number> | null, jaNoEvento: Set<string>) {
  const aberto = evento.candidaturas_abertas !== false && inicioDe(evento).getTime() > Date.now();
  if (!aberto || (!promovidos.length && !(livres && (livres.masculino || livres.feminino)))) return;
  const nome = evento.ritual_numero_geral ? `Ritual Nº ${evento.ritual_numero_geral}` : evento.titulo;
  const url = urlRitualGuarnicao(evento);
  after(async () => {
    if (promovidos.length) {
      await enviarPush(promovidos, { titulo: "Você entrou na guarnição!", corpo: `Abriu vaga no ${nome} (${quandoCurto(evento)}) e você saiu da lista de espera.`, url, tag: `promovido-${evento.$id}` });
    }
    if (livres && (livres.masculino || livres.feminino)) {
      const usuarios = await mapaUsuarios();
      for (const sexo of ["masculino", "feminino"] as const) {
        if (!livres[sexo]) continue;
        const alvo = [...usuarios.values()].filter((u) => u.ativo && u.funcao === "guardiao" && u.sexo === sexo && !jaNoEvento.has(u.id)).map((u) => u.id);
        await enviarPush(alvo, {
          titulo: `Abriu vaga para ${sexo === "masculino" ? "guardião" : "guardiã"}`,
          corpo: `${nome} · ${quandoCurto(evento)}. Toque para se candidatar.`,
          url,
          tag: `vaga-${evento.$id}-${sexo}`,
        });
      }
    }
  });
}

async function candidaturaDe(eventoId: string, usuarioId: string) {
  const r = await listar<Candidatura>(TABLES.candidaturas, [Query.equal("evento_id", eventoId), Query.equal("usuario_id", usuarioId)]);
  return r[0] ?? null;
}

/** Entra na fila (no fim). A confirmação ou a espera é decidida em `reorganizar`. */
async function entrarNaFila(eventoId: string, usuarioId: string, sexo: Sexo, alteradoPor: string) {
  const { tablesDB } = createAdminClient();
  const existente = await candidaturaDe(eventoId, usuarioId);
  const dados = { sexo, situacao: "espera" as const, ordem: Date.now(), alterado_por: alteradoPor };
  if (existente) {
    if (existente.situacao === "confirmada" || existente.situacao === "espera") return { jaEstava: true };
    await tablesDB.updateRow({ ...base, rowId: existente.$id, data: dados });
  } else {
    await tablesDB.createRow({ ...base, rowId: ID.unique(), data: { ...dados, evento_id: eventoId, usuario_id: usuarioId } });
  }
  return { jaEstava: false };
}

async function sairDaFila(eventoId: string, usuarioId: string, situacao: "cancelada" | "removida", alteradoPor: string) {
  const { tablesDB } = createAdminClient();
  const existente = await candidaturaDe(eventoId, usuarioId);
  if (!existente || (existente.situacao !== "confirmada" && existente.situacao !== "espera")) return false;
  await tablesDB.updateRow({ ...base, rowId: existente.$id, data: { situacao, alterado_por: alteradoPor } });
  return true;
}

export type Resultado = { ok?: string; erro?: string };

/** O próprio guardião se candidata. */
export async function candidatar(
  evento: Evento,
  tipo: TipoEvento | undefined,
  usuario: { id: string; funcaoRitual: string; sexo: Sexo | null },
): Promise<Resultado> {
  if (!temGuarnicao(tipo, evento)) return { erro: "Este evento não tem guarnição." };
  if (usuario.funcaoRitual !== "guardiao") return { erro: "Só quem tem a função Guardião pode se candidatar." };
  if (!usuario.sexo) return { erro: "Informe seu gênero em Meu perfil para se candidatar." };
  if (evento.candidaturas_abertas === false) return { erro: "As candidaturas deste evento estão fechadas." };
  if (inicioDe(evento).getTime() <= Date.now()) return { erro: "Este evento já começou." };
  // Limite de participações por mês (a coordenação pode escalar além do limite, pelo app ou pelo painel)
  const { limiteMes } = await regrasGuarnicao();
  if (limiteMes > 0) {
    const mes = evento.data.slice(0, 7);
    const ja = await participacoesNoMes(usuario.id, mes, evento.$id);
    if (ja >= limiteMes) {
      const nome = MESES_NOME[Number(mes.slice(5)) - 1];
      return { erro: `Você já tem ${ja} ${ja === 1 ? "participação" : "participações"} em ${nome}, o limite do mês. Fale com a coordenação se precisar.` };
    }
  }
  const r = await entrarNaFila(evento.$id, usuario.id, usuario.sexo, usuario.id);
  if (r.jaEstava) return { erro: `Você já está ${concordar(usuario.sexo, "inscrito", "inscrita")} neste evento.` };
  await reorganizar(evento, usuario.id);
  const minha = await candidaturaDe(evento.$id, usuario.id);
  return minha?.situacao === "confirmada"
    ? { ok: "Candidatura confirmada. Você está na guarnição deste evento." }
    : { ok: `As vagas estão preenchidas: você entrou na lista de espera e será ${concordar(usuario.sexo, "chamado", "chamada")} se alguém sair.` };
}

/** O próprio guardião cancela (até 4 h antes do início). */
export async function cancelar(evento: Evento, usuarioId: string): Promise<Resultado> {
  const { horas } = await regrasGuarnicao();
  if (Date.now() > prazoCancelamento(evento, horas).getTime()) {
    return { erro: `O cancelamento só é possível até ${horas} ${horas === 1 ? "hora" : "horas"} antes do início. Fale com a coordenação.` };
  }
  const saiu = await sairDaFila(evento.$id, usuarioId, "cancelada", usuarioId);
  if (!saiu) return { erro: "Você não tem candidatura neste evento." };
  await reorganizar(evento, usuarioId, true);
  return { ok: "Participação cancelada." };
}

/** Coordenação escala diretamente um guardião, sem ocupar ou tomar uma das vagas configuradas. */
export async function adicionarGuardiao(evento: Evento, usuario: { id: string; sexo: Sexo | null }, porId: string): Promise<Resultado> {
  if (!usuario.sexo) return { erro: "Essa pessoa não tem gênero informado no cadastro." };
  const { tablesDB } = createAdminClient();
  const existente = await candidaturaDe(evento.$id, usuario.id);
  if (existente?.situacao === "confirmada" && existente.ordem === 0) return { erro: "Essa pessoa já foi escalada diretamente." };
  if (existente?.situacao === "confirmada") return { erro: "Essa pessoa já está escalada neste evento." };
  const dados = { sexo: usuario.sexo, situacao: "confirmada" as const, ordem: 0, justificativa: null, alterado_por: porId };
  if (existente) await tablesDB.updateRow({ ...base, rowId: existente.$id, data: dados });
  else await tablesDB.createRow({ ...base, rowId: ID.unique(), data: { ...dados, evento_id: evento.$id, usuario_id: usuario.id } });
  await reorganizar(evento, porId);
  return { ok: "Guardião escalado diretamente, mesmo com as vagas preenchidas." };
}

/** Coordenador retira um guardião (sem prazo); o primeiro da espera assume a vaga. */
export async function removerGuardiao(evento: Evento, usuarioId: string, porId: string): Promise<Resultado> {
  const saiu = await sairDaFila(evento.$id, usuarioId, "removida", porId);
  if (!saiu) return { erro: "Essa pessoa não está neste evento." };
  await reorganizar(evento, porId, true);
  return { ok: "Guardião retirado." };
}

/** Retira candidaturas futuras afetadas por uma suspensão ou pela perda da função (rituais e reuniões). Preserva o histórico. */
export async function retirarParticipacoesFuturas(usuarioId: string, porId: string, antesDe?: string) {
  const candidaturas = await participacoesDe(usuarioId);
  // Presenças e justificativas em reuniões ficam de fora de participacoesDe: busca à parte
  const emReunioes = (await listar<Candidatura>(TABLES.candidaturas, [Query.equal("usuario_id", usuarioId), Query.equal("situacao", ["confirmada", "justificada"])]))
    .filter((c) => !candidaturas.some((x) => x.$id === c.$id));
  if (!candidaturas.length && !emReunioes.length) return;
  const ids = [...new Set([...candidaturas, ...emReunioes].map((c) => c.evento_id))];
  const eventos: Evento[] = [];
  for (let i = 0; i < ids.length; i += 100) eventos.push(...await listarEventos({ ids: ids.slice(i, i + 100) }));
  const reunioesIds = new Set(emReunioes.map((c) => c.evento_id));
  const agora = Date.now();
  const limite = antesDe ? Date.parse(antesDe) : Infinity;
  let falhas = 0;
  for (const evento of eventos) {
    const inicio = inicioDe(evento).getTime();
    if (inicio > agora && inicio < limite) {
      try {
        if (reunioesIds.has(evento.$id)) await retirarDaReuniao(evento, usuarioId, porId);
        else await removerGuardiao(evento, usuarioId, porId);
      } catch {
        falhas++;
      }
    }
  }
  if (falhas) throw new Error(`Não foi possível retirar o guardião de ${falhas} ritual(is).`);
}

/** Coordenador ajusta as vagas e/ou abre e fecha as candidaturas; a fila se reorganiza na hora. */
export async function ajustarGuarnicao(
  evento: Evento,
  mudar: { masculino?: number; feminino?: number; abertas?: boolean },
  porId: string,
): Promise<Resultado> {
  const { tablesDB } = createAdminClient();
  // Valores vindos do navegador: só números de 0 a 50 e verdadeiro/falso
  const numero = (n: unknown) => (typeof n === "number" && Number.isFinite(n) ? Math.max(0, Math.min(50, Math.round(n))) : null);
  const dados: Record<string, unknown> = {};
  if (mudar.masculino !== undefined) {
    const n = numero(mudar.masculino);
    if (n === null) return { erro: "Quantidade de vagas inválida." };
    dados.vagas_guardioes = n;
  }
  if (mudar.feminino !== undefined) {
    const n = numero(mudar.feminino);
    if (n === null) return { erro: "Quantidade de vagas inválida." };
    dados.vagas_guardias = n;
  }
  if (mudar.abertas !== undefined) dados.candidaturas_abertas = mudar.abertas === true;
  if (!Object.keys(dados).length) return { ok: "Nada a mudar." };
  await tablesDB.updateRow({ databaseId: DB_ID, tableId: TABLES.eventos, rowId: evento.$id, data: dados });
  // Só avisa de vaga nova quando a coordenação aumenta as vagas ou reabre as candidaturas
  const aumentou =
    (mudar.masculino ?? 0) > (evento.vagas_guardioes ?? VAGAS_PADRAO) || (mudar.feminino ?? 0) > (evento.vagas_guardias ?? VAGAS_PADRAO) || (mudar.abertas === true && evento.candidaturas_abertas === false);
  await reorganizar({ ...evento, ...dados } as Evento, porId, aumentou);
  return { ok: mudar.abertas !== undefined ? (mudar.abertas ? "Candidaturas abertas." : "Candidaturas fechadas.") : "Vagas atualizadas." };
}

// ───────── Reuniões: presença dos guardiões ─────────
// Todos os guardiões ingressam (candidatura confirmada, sem vagas, espera nem limite mensal) ou justificam a ausência.

export const JUSTIFICATIVA_MIN = 30;
export const JUSTIFICATIVA_MAX = 200;

/**
 * Presenças e justificativas de uma reunião. A equipe escalada já conta como confirmada,
 * a não ser que tenham algum registro próprio (retirado pela coordenação, cancelou ou justificou).
 */
export async function presencasDaReuniao(evento: EquipeReuniao) {
  return comEquipeAutomatica(evento, await listar<Candidatura>(TABLES.candidaturas, [Query.equal("evento_id", evento.$id), Query.orderAsc("ordem")]));
}

/** Todos os registros das reuniões, inclusive cancelamentos, para respeitar a resposta da equipe escalada. */
export async function registrosDasReunioes(ids: string[]) {
  const todas: Candidatura[] = [];
  for (let i = 0; i < ids.length; i += 100) todas.push(...(await listar<Candidatura>(TABLES.candidaturas, [Query.equal("evento_id", ids.slice(i, i + 100))])));
  return todas;
}

/** Dos registros de uma reunião, fica o que vale (confirmados e justificados) mais a equipe escalada que ainda não respondeu. */
type EquipeReuniao = Pick<Evento, "$id" | "mestres" | "guardioes_escalados_reuniao"> & Partial<Pick<Evento, "guardioes">>;

export function guardioesDaReuniao(evento: Pick<Evento, "guardioes_escalados_reuniao"> & Partial<Pick<Evento, "guardioes">>) {
  return [...new Set([...(evento.guardioes_escalados_reuniao ?? []), ...(evento.guardioes ?? [])])];
}

export function comEquipeAutomatica(evento: EquipeReuniao, todas: Candidatura[]) {
  const comRegistro = new Set(todas.map((c) => c.usuario_id));
  const automaticas = [...new Set([...(evento.mestres ?? []), ...guardioesDaReuniao(evento)])]
    .filter((id) => !comRegistro.has(id))
    .map((id) => ({ $id: `auto-${id}`, evento_id: evento.$id, usuario_id: id, sexo: "masculino", situacao: "confirmada", ordem: 0, justificativa: null, alterado_por: null, $createdAt: "", $updatedAt: "" }) as Candidatura);
  return [...automaticas, ...todas.filter((c) => c.situacao === "confirmada" || c.situacao === "justificada")];
}

/** Novas escalas recebem um registro real; respostas anteriores continuam valendo. */
export async function registrarConfirmacoesDaEquipe(evento: Evento, ids: string[], porId: string, ordem?: number) {
  const usuarios = await mapaUsuarios();
  for (const id of new Set(ids)) {
    const pessoa = usuarios.get(id);
    if (pessoa?.ativo && !(await candidaturaDe(evento.$id, id))) await gravarPresenca(evento, id, pessoa.sexo, porId, ordem);
  }
}

/** Gerencia quem conduz esta reunião, sem mudar as labels do usuário. */
export async function marcarMestreDaReuniao(evento: Evento, usuarioId: string, incluir: boolean, porId: string): Promise<Resultado> {
  const atuais = evento.mestres ?? [];
  if (incluir) {
    const pessoa = (await mapaUsuarios()).get(usuarioId);
    if (!pessoa?.ativo || pessoa.funcao !== "mestre") return { erro: "Escolha um mestre ativo." };
    await registrarConfirmacoesDaEquipe(evento, [usuarioId], porId, guardioesDaReuniao(evento).includes(usuarioId) || atuais.includes(usuarioId) ? 0 : undefined);
  } else {
    if (!atuais.includes(usuarioId)) return { erro: "Essa pessoa não é mestre desta reunião." };
    await registrarConfirmacoesDaEquipe(evento, [usuarioId], porId, 0);
  }
  const mestres = incluir ? [...new Set([...atuais, usuarioId])] : atuais.filter((id) => id !== usuarioId);
  await createAdminClient().tablesDB.updateRow({ databaseId: DB_ID, tableId: TABLES.eventos, rowId: evento.$id, data: { mestres } });
  await sinalizarMudanca(evento.$id);
  return { ok: incluir ? "Mestre incluído no ritual." : "Mestre retirado do ritual. A presença foi mantida." };
}

/** Tira a presença; quem foi confirmado automaticamente ganha um registro para deixar de contar como confirmado. */
async function sairDaReuniao(evento: Pick<Evento, "$id" | "mestres" | "guardioes" | "guardioes_escalados_reuniao">, usuarioId: string, situacao: "cancelada" | "removida", alteradoPor: string) {
  const { tablesDB } = createAdminClient();
  const existente = await candidaturaDe(evento.$id, usuarioId);
  if (existente) {
    if (existente.situacao !== "confirmada") return false;
    await tablesDB.updateRow({ ...base, rowId: existente.$id, data: { situacao, alterado_por: alteradoPor } });
    // Quem já tinha gasto crédito nesta reunião (RN007): o crédito volta ao sair. Import tardio: creditos.ts importa este arquivo.
    if (existente.credito_id) {
      const { devolverCreditoPresenca } = await import("./creditos");
      await devolverCreditoPresenca({ $id: existente.$id, usuario_id: usuarioId, evento_id: evento.$id, credito_id: existente.credito_id }, alteradoPor, "Saiu da reunião").catch((e) => console.error("Devolver crédito da reunião:", e instanceof Error ? e.message : e));
    }
    await tirarDosGuardioesDoDia(evento, usuarioId);
    return true;
  }
  if (!(evento.mestres ?? []).includes(usuarioId) && !guardioesDaReuniao(evento).includes(usuarioId)) return false;
  const sexo = (await mapaUsuarios()).get(usuarioId)?.sexo ?? "masculino";
  await tablesDB.createRow({ ...base, rowId: ID.unique(), data: { evento_id: evento.$id, usuario_id: usuarioId, sexo, situacao, ordem: Date.now(), alterado_por: alteradoPor } });
  await tirarDosGuardioesDoDia(evento, usuarioId);
  return true;
}

/** Grava a presença (cria a candidatura ou reativa uma cancelada, retirada ou justificada). */
async function gravarPresenca(evento: Evento, usuarioId: string, sexo: Sexo | null, porId: string, ordem = Date.now()) {
  const { tablesDB } = createAdminClient();
  const existente = await candidaturaDe(evento.$id, usuarioId);
  if (existente?.situacao === "confirmada") return false;
  const dados = { sexo: sexo ?? existente?.sexo ?? "masculino", situacao: "confirmada" as const, ordem, justificativa: null, alterado_por: porId };
  if (existente) await tablesDB.updateRow({ ...base, rowId: existente.$id, data: dados });
  else await tablesDB.createRow({ ...base, rowId: ID.unique(), data: { ...dados, evento_id: evento.$id, usuario_id: usuarioId } });
  return true;
}

/** O próprio guardião marca presença na reunião (até o prazo configurado depois do início). */
export async function ingressarReuniao(
  evento: Evento,
  tipo: TipoEvento | undefined,
  usuario: { id: string; funcaoRitual: string; sexo: Sexo | null },
): Promise<Resultado> {
  if (!ehReuniao(tipo)) return { erro: "Este evento não é uma reunião." };
  if (usuario.funcaoRitual !== "guardiao" && usuario.funcaoRitual !== "mestre") return { erro: "Só guardiões e mestres marcam presença." };
  const { horasPresenca } = await regrasGuarnicao();
  if (Date.now() > fimPrazoPresenca(evento, horasPresenca).getTime()) return { erro: "O prazo para confirmar presença nesta reunião já encerrou." };
  const novo = await gravarPresenca(evento, usuario.id, usuario.sexo, usuario.id);
  await sinalizarMudanca(evento.$id);
  return novo ? { ok: "Presença confirmada." } : { erro: "Sua presença já está confirmada." };
}

/** O guardião cancela a própria presença (até o prazo antes do início, como nos rituais). */
export async function cancelarPresenca(evento: Evento, usuarioId: string): Promise<Resultado> {
  const { horas } = await regrasGuarnicao();
  if (Date.now() > prazoCancelamento(evento, horas).getTime()) {
    return { erro: `O cancelamento só é possível até ${horas} ${horas === 1 ? "hora" : "horas"} antes do início. Se não puder vir, justifique a ausência.` };
  }
  const saiu = await sairDaReuniao(evento, usuarioId, "cancelada", usuarioId);
  await sinalizarMudanca(evento.$id);
  return saiu ? { ok: "Presença cancelada." } : { erro: "Você não marcou presença nesta reunião." };
}

/** Mestre ou coordenação inclui um guardião na lista de presença (a qualquer momento). */
export async function incluirNaReuniao(evento: Evento, usuario: { id: string; sexo: Sexo | null }, porId: string): Promise<Resultado> {
  const novo = await gravarPresenca(evento, usuario.id, usuario.sexo, porId);
  await sinalizarMudanca(evento.$id);
  return novo ? { ok: "Presença registrada." } : { erro: "Essa pessoa já está na lista de presença." };
}

/** Mestre ou coordenação tira um guardião da lista de presença. */
export async function retirarDaReuniao(evento: Evento, usuarioId: string, porId: string): Promise<Resultado> {
  const saiu = await sairDaReuniao(evento, usuarioId, "removida", porId);
  await sinalizarMudanca(evento.$id);
  return saiu ? { ok: "Presença retirada." } : { erro: "Essa pessoa não está na lista de presença." };
}

/** Registra (ou edita) a justificativa de ausência. Vale a qualquer momento; quem estava presente passa para justificados. */
export async function justificarAusencia(evento: Evento, usuario: { id: string; sexo: Sexo | null }, texto: string, porId: string): Promise<Resultado> {
  const limpo = typeof texto === "string" ? texto.trim() : "";
  if (limpo.length < JUSTIFICATIVA_MIN) return { erro: `Descreva a justificativa (mínimo de ${JUSTIFICATIVA_MIN} caracteres).` };
  if (limpo.length > JUSTIFICATIVA_MAX) return { erro: `A justificativa pode ter até ${JUSTIFICATIVA_MAX} caracteres.` };
  const { tablesDB } = createAdminClient();
  const existente = await candidaturaDe(evento.$id, usuario.id);
  const dados = { sexo: usuario.sexo ?? existente?.sexo ?? "masculino", situacao: "justificada" as const, justificativa: limpo, ordem: Date.now(), alterado_por: porId };
  if (existente) await tablesDB.updateRow({ ...base, rowId: existente.$id, data: dados });
  else await tablesDB.createRow({ ...base, rowId: ID.unique(), data: { ...dados, evento_id: evento.$id, usuario_id: usuario.id } });
  await tirarDosGuardioesDoDia(evento, usuario.id);
  await sinalizarMudanca(evento.$id);
  return { ok: "Justificativa registrada." };
}

/** Coordenação apaga uma justificativa (a pessoa volta a "sem resposta"). */
export async function removerJustificativa(evento: Evento, usuarioId: string, porId: string): Promise<Resultado> {
  const { tablesDB } = createAdminClient();
  const existente = await candidaturaDe(evento.$id, usuarioId);
  if (existente?.situacao !== "justificada") return { erro: "Essa pessoa não tem justificativa." };
  await tablesDB.updateRow({ ...base, rowId: existente.$id, data: { situacao: "removida", justificativa: null, alterado_por: porId } });
  await sinalizarMudanca(evento.$id);
  return { ok: "Justificativa removida." };
}

/** Tira a pessoa da lista de guardiões do dia da reunião (ela saiu dos confirmados). */
async function tirarDosGuardioesDoDia(evento: Pick<Evento, "$id" | "guardioes">, usuarioId: string) {
  const atuais = evento.guardioes ?? [];
  if (!atuais.includes(usuarioId)) return;
  const { tablesDB } = createAdminClient();
  await tablesDB.updateRow({ databaseId: DB_ID, tableId: TABLES.eventos, rowId: evento.$id, data: { guardioes: atuais.filter((id) => id !== usuarioId) } });
}

/**
 * Mestre ou coordenação marca (ou desmarca) quem foi guardião do dia numa reunião. Fica em `evento.guardioes`,
 * a mesma lista que as estatísticas leem para saber quem serviu. Mestres também podem servir como guardiões.
 */
export async function marcarGuardiaoDoDia(evento: Evento, usuarioId: string, ligado: boolean, porId: string): Promise<Resultado> {
  const atuais = evento.guardioes ?? [];
  const { tablesDB } = createAdminClient();
  if (!ligado) {
    if (!guardioesDaReuniao(evento).includes(usuarioId)) return { erro: "Essa pessoa não está na escala." };
    await registrarConfirmacoesDaEquipe(evento, [usuarioId], porId, 0);
    await tablesDB.updateRow({ databaseId: DB_ID, tableId: TABLES.eventos, rowId: evento.$id, data: { guardioes: atuais.filter((id) => id !== usuarioId), guardioes_escalados_reuniao: guardioesDaReuniao(evento).filter((id) => id !== usuarioId) } });
    await sinalizarMudanca(evento.$id);
    return { ok: "Pessoa retirada da escala. A presença foi mantida." };
  }
  const alvo = (await mapaUsuarios()).get(usuarioId);
  if (!alvo?.ativo || (alvo.funcao !== "guardiao" && alvo.funcao !== "mestre")) return { erro: "Escolha um membro ativo da equipe." };
  const jaConfirmadoAutomaticamente = [...(evento.mestres ?? []), ...guardioesDaReuniao(evento)].includes(usuarioId);
  await registrarConfirmacoesDaEquipe(evento, [usuarioId], porId, jaConfirmadoAutomaticamente ? 0 : undefined);
  const confirmada = (await presencasDaReuniao(evento)).some((c) => c.usuario_id === usuarioId && c.situacao === "confirmada");
  await tablesDB.updateRow({ databaseId: DB_ID, tableId: TABLES.eventos, rowId: evento.$id, data: { guardioes_escalados_reuniao: [...new Set([...guardioesDaReuniao(evento), usuarioId])], guardioes: confirmada ? [...new Set([...atuais, usuarioId])] : atuais } });
  await sinalizarMudanca(evento.$id);
  return { ok: "Guardião incluído na escala." };
}
