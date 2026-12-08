"use server";

import { revalidatePath } from "next/cache";
import { exigirGestaoOperacionalDoEvento, guardiaoEmGestao, podeGerenciarOuGuardiao, podeIsentarContribuicao } from "@/lib/gestao-evento";
import { getUsuario } from "@/lib/auth";
import { getEvento } from "@/lib/data";
import { ID, Query } from "node-appwrite";
import { createAdminClient } from "@/lib/appwrite";
import { COMPROVANTES_BUCKET_ID, DB_ID, LABEL_PARTICIPANTE, TABLES } from "@/lib/config";
import { arquivoOtimizado } from "@/lib/imagem-servidor";
import { conferirImagem } from "@/lib/imagem";
import { lerDoses, lerDosesEquipe, mesclarDoses, validarDoses, type Dose } from "@/lib/doses";
import { candidaturasDoEvento } from "@/lib/guarnicao";
import { usarCreditoNaInscricao } from "@/lib/creditos";
import { bonificarParticipanteAniversario } from "@/lib/bonus-aniversario";
import { listar } from "@/lib/data";
import type { Inscricao } from "@/lib/types";
import { ehParticipante, salvarContato } from "@/lib/usuarios";
import { definirPagamento, excluirInscricao, incluirParticipante, removerParticipante, type Resultado } from "@/lib/inscricoes";
import { lerForma, lerValor } from "@/lib/pagamento-regras";
import { capitalizarNomeProprio } from "@/lib/format";
import { arquivos } from "@/lib/arquivos";

function revalidar(eventoId: string) {
  revalidatePath(`/admin/eventos/${eventoId}`);
  revalidatePath("/admin/eventos");
  revalidatePath("/admin/pagamentos");
  revalidatePath("/admin/creditos");
  revalidatePath(`/eventos/${eventoId}`);
  revalidatePath("/minha-conta");
  revalidatePath("/admin/participantes", "layout");
}

/** Anotação interna da inscrição, sem interferir nos dados da contribuição. */
export async function salvarAnotacaoAction(eventoId: string, inscricaoId: string, texto: unknown): Promise<Resultado> {
  const u = await getUsuario();
  const evento = await getEvento(eventoId);
  if (!u || !evento || !(await podeGerenciarOuGuardiao(u, evento))) return { erro: "Sem permissão para anotar esta participação." };
  if (typeof texto !== "string" || texto.length > 2000) return { erro: "A anotação deve ter até 2.000 caracteres." };
  const { tablesDB } = createAdminClient();
  let usuarioId: string;
  try {
    const inscricao = await tablesDB.getRow({ databaseId: DB_ID, tableId: TABLES.inscricoes, rowId: inscricaoId }) as unknown as Inscricao;
    if (inscricao.evento_id !== eventoId || inscricao.situacao === "cancelada") return { erro: "Inscrição inválida para este evento." };
    usuarioId = inscricao.usuario_id;
    await tablesDB.updateRow({ databaseId: DB_ID, tableId: TABLES.inscricoes, rowId: inscricaoId, data: { anotacao: texto.trim() || null } });
  } catch (erro) {
    console.error("Salvar anotação da inscrição:", erro);
    return { erro: "Não foi possível salvar a anotação. Tente novamente." };
  }
  revalidatePath(`/admin/eventos/${eventoId}`);
  revalidatePath(`/admin/participantes/${usuarioId}`);
  return { ok: "Anotação salva." };
}

/** Coordenação (ou o mestre do evento) inclui um participante manualmente. */
export async function incluirParticipanteAction(eventoId: string, usuarioId: string): Promise<Resultado> {
  const g = await exigirGestaoOperacionalDoEvento(eventoId);
  if (g.erro !== undefined) return { erro: g.erro };
  const { u, evento } = g;
  const r = await incluirParticipante(evento, usuarioId, u.id);
  revalidar(eventoId);
  return r;
}

/**
 * Inclui alguém que ainda não tem cadastro: cria uma conta só com o nome (sem e-mail nem senha, então
 * não entra no sistema), marcada como participante e "avulso", e inscreve no evento. Assim a pessoa
 * aparece em todas as listas e contribuições como qualquer outra.
 */
export async function incluirAvulsoAction(eventoId: string, nomeBruto: string): Promise<Resultado> {
  const g = await exigirGestaoOperacionalDoEvento(eventoId);
  if (g.erro !== undefined) return { erro: g.erro };
  const { u, evento } = g;
  const nome = capitalizarNomeProprio(String(nomeBruto ?? "").trim().replace(/\s+/g, " ").slice(0, 128));
  if (nome.length < 3) return { erro: "Digite o nome da pessoa (pelo menos 3 letras)." };

  const { users } = createAdminClient();
  let userId: string | null = null;
  try {
    const conta = await users.create({ userId: ID.unique(), name: nome });
    userId = conta.$id;
    await users.updateLabels({ userId, labels: [LABEL_PARTICIPANTE, "avulso"] });
    await users.updatePrefs({ userId, prefs: { avulso: true, funcao_ritual: "nenhuma", incluido_por: u.id } });
  } catch (e) {
    if (userId) await users.delete({ userId }).catch(() => {});
    console.error("Incluir sem cadastro:", e instanceof Error ? e.message : e);
    return { erro: "Não foi possível incluir agora. Tente de novo." };
  }
  const r = await incluirParticipante(evento, userId, u.id);
  if (r.erro) await users.delete({ userId }).catch(() => {});
  revalidar(eventoId);
  return r.erro ? r : { ok: r.ok?.replace("Participante incluído", `${nome} incluído(a) sem cadastro`) ?? "Incluído." };
}

/** Coordenação (ou o mestre do evento) cancela a participação de alguém (bloqueado se a contribuição já foi confirmada). */
export async function removerParticipanteAction(eventoId: string, usuarioId: string): Promise<Resultado> {
  const g = await exigirGestaoOperacionalDoEvento(eventoId);
  if (g.erro !== undefined) return { erro: g.erro };
  const { u, evento } = g;
  const r = await removerParticipante(evento, usuarioId, u.id);
  revalidar(eventoId);
  return r;
}

/** Coordenação (ou o mestre do evento) exclui a participação (só com a contribuição pendente). */
export async function excluirInscricaoAction(eventoId: string, inscricaoId: string): Promise<Resultado> {
  const g = await exigirGestaoOperacionalDoEvento(eventoId);
  if (g.erro !== undefined) return { erro: g.erro };
  const r = await excluirInscricao(g.evento, inscricaoId, g.u.id);
  revalidar(eventoId);
  return r;
}

/** Coordenação (ou o mestre do evento) confirma o pagamento de uma inscrição, com o valor recebido (vazio mantém o valor informado). */
export async function editarValorContribuicaoAction(eventoId: string, inscricaoId: string, entrada: unknown): Promise<Resultado> {
  const g = await exigirGestaoOperacionalDoEvento(eventoId);
  if (g.erro !== undefined) return { erro: g.erro };
  const lido = lerValor(entrada);
  if ("erro" in lido) return { erro: lido.erro };
  if (lido.valor === null) return { erro: "Informe o valor da contribuição." };
  const { tablesDB } = createAdminClient();
  try {
    const atual = await tablesDB.getRow({ databaseId: DB_ID, tableId: TABLES.inscricoes, rowId: inscricaoId }) as unknown as Inscricao;
    if (atual.evento_id !== eventoId || atual.situacao === "cancelada") return { erro: "Inscrição inválida para este evento." };
    if (["credito", "aniversario", "isento"].includes(atual.pagamento) || atual.usou_pacote) return { erro: "Esta contribuição não usa valor em dinheiro." };
    await tablesDB.updateRow({ databaseId: DB_ID, tableId: TABLES.inscricoes, rowId: inscricaoId, data: { valor: lido.valor } });
  } catch {
    return { erro: "Não foi possível salvar o valor. Tente novamente." };
  }
  revalidar(eventoId);
  return { ok: "Valor atualizado." };
}

export async function confirmarPagamentoAction(eventoId: string, inscricaoId: string, valorBruto?: unknown, pacoteBruto?: unknown, formaBruta?: unknown): Promise<Resultado> {
  const g = await exigirGestaoOperacionalDoEvento(eventoId);
  if (g.erro !== undefined) return { erro: g.erro };
  const { u } = g;
  // Pacote: sem valor em R$; a observação é livre (ex.: "2/4 1") e aparece na lista
  if (pacoteBruto !== undefined && pacoteBruto !== null && pacoteBruto !== false) {
    const obs = String(pacoteBruto).trim().replace(/\s+/g, " ").slice(0, 30);
    const r = await definirPagamento(eventoId, inscricaoId, "pago", u.id, null, { obs });
    revalidar(eventoId);
    return r;
  }
  const lido = lerValor(valorBruto);
  if ("erro" in lido) return { erro: lido.erro };
  const forma = lerForma(formaBruta);
  if ("erro" in forma) return { erro: forma.erro };
  const r = await definirPagamento(eventoId, inscricaoId, "pago", u.id, lido.valor, null, forma.forma);
  revalidar(eventoId);
  return r;
}

/** Coordenação (ou o mestre do evento) marca a inscrição como isenta da contribuição. */
export async function isentarPagamentoAction(eventoId: string, inscricaoId: string): Promise<Resultado> {
  const g = await exigirGestaoOperacionalDoEvento(eventoId);
  if (g.erro !== undefined) return { erro: g.erro };
  const { u, evento } = g;
  if (!podeIsentarContribuicao(u, evento) && !(await guardiaoEmGestao(u, evento))) return { erro: "Só a gestão autorizada deste ritual pode isentar a contribuição." };
  const r = await definirPagamento(eventoId, inscricaoId, "isento", u.id);
  revalidar(eventoId);
  return r;
}

/** Coordenação (ou o mestre do evento) desfaz a confirmação/isenção, voltando o pagamento para pendente. */
export async function reabrirPagamentoAction(eventoId: string, inscricaoId: string): Promise<Resultado> {
  const g = await exigirGestaoOperacionalDoEvento(eventoId);
  if (g.erro !== undefined) return { erro: g.erro };
  const { u } = g;
  const r = await definirPagamento(eventoId, inscricaoId, "pendente", u.id);
  revalidar(eventoId);
  return r;
}

/**
 * Coordenação (ou o mestre do evento) informa os dados de contato de um participante inscrito
 * neste evento: nome, e-mail, WhatsApp, cidade/estado e CPF. Útil para quem foi incluído sem cadastro.
 * Trocar um e-mail que já existe continua só com o Admin (o "esqueci a senha" iria para o novo endereço).
 */
export async function informarDadosAction(eventoId: string, usuarioId: string, form: FormData): Promise<Resultado> {
  const g = await exigirGestaoOperacionalDoEvento(eventoId);
  if (g.erro !== undefined) return { erro: g.erro };
  const { u } = g;

  const inscrito = await listar<Inscricao>(TABLES.inscricoes, [Query.equal("evento_id", eventoId), Query.equal("usuario_id", usuarioId), Query.limit(1)]);
  if (!inscrito.length) return { erro: "Essa pessoa não está inscrita neste evento." };

  const email = String(form.get("email") ?? "").trim().toLowerCase();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { erro: "Informe um e-mail válido." };
  const nome = form.has("nome") ? String(form.get("nome") ?? "").trim().replace(/\s+/g, " ").slice(0, 128) : null;
  if (nome !== null && nome.length < 3) return { erro: "Informe o nome (pelo menos 3 letras)." };

  const { users } = createAdminClient();
  try {
    const conta = await users.get({ userId: usuarioId });
    if (!ehParticipante(conta.labels)) return { erro: "Só é possível informar dados de participantes." };
    if (nome && nome !== conta.name) await users.updateName({ userId: usuarioId, name: nome });
    const atual = (conta.email ?? "").toLowerCase();
    if (email && email !== atual) {
      if (atual && u.perfil !== "admin") return { erro: "Só o Admin pode trocar um e-mail já cadastrado." };
      try {
        await users.updateEmail({ userId: usuarioId, email });
      } catch (e) {
        const msg = e instanceof Error ? e.message : "";
        return { erro: msg.includes("already") || msg.includes("exists") ? "Já existe outra conta com esse e-mail." : "Não foi possível salvar o e-mail." };
      }
    }
  } catch (e) {
    console.error("Informar dados:", e instanceof Error ? e.message : e);
    return { erro: "Não foi possível salvar agora. Tente de novo." };
  }

  // Só os campos de contato: o resto da ficha fica como está
  const contato = new FormData();
  for (const k of ["telefone", "estado", "cidade"]) contato.set(k, String(form.get(k) ?? ""));
  // CPF já cadastrado não volta para o navegador: campo vazio mantém o atual
  if (form.has("data_nascimento")) contato.set("data_nascimento", String(form.get("data_nascimento") ?? ""));
  const r = await salvarContato(usuarioId, contato);
  if (r.erro) return { erro: r.erro };
  revalidar(eventoId);
  return { ok: "Dados do participante salvos." };
}

/**
 * Coordenação (ou o mestre do evento) anexa ou troca o comprovante de uma inscrição: foto da galeria
 * ou da câmera, reduzida no navegador antes do envio. Não muda a situação da contribuição: quem
 * anexa confirma, isenta ou reabre depois, se quiser. O comprovante anterior é apagado.
 */
export async function anexarComprovanteAction(eventoId: string, inscricaoId: string, form: FormData): Promise<Resultado> {
  const g = await exigirGestaoOperacionalDoEvento(eventoId);
  if (g.erro !== undefined) return { erro: g.erro };

  const arquivo = form.get("comprovante");
  if (!(arquivo instanceof File) || arquivo.size === 0) return { erro: "Escolha uma imagem do comprovante." };
  const invalida = conferirImagem(arquivo, "comprovante");
  if (invalida) return { erro: invalida };

  const { tablesDB } = createAdminClient();
  const row = (await tablesDB.getRow({ databaseId: DB_ID, tableId: TABLES.inscricoes, rowId: inscricaoId }).catch(() => null)) as unknown as Inscricao | null;
  if (!row || row.evento_id !== eventoId) return { erro: "Inscrição não encontrada neste evento." };
  if (row.situacao === "cancelada") return { erro: "Esta inscrição foi cancelada." };

  let novoId: string;
  try {
    const novo = await arquivos.createFile({
      bucketId: COMPROVANTES_BUCKET_ID, fileId: ID.unique(), file: (await arquivoOtimizado(arquivo, arquivo.name, "comprovante")).input,
    });
    novoId = novo.$id;
  } catch (e) {
    console.error("Anexar comprovante:", e instanceof Error ? e.message : e);
    return { erro: "Não foi possível enviar o comprovante. Use PNG, JPG ou WEBP." };
  }
  await tablesDB.updateRow({ databaseId: DB_ID, tableId: TABLES.inscricoes, rowId: inscricaoId, data: { comprovante_file_id: novoId, alterado_por: g.u.id } });
  if (row.comprovante_file_id) await arquivos.deleteFile({ bucketId: COMPROVANTES_BUCKET_ID, fileId: row.comprovante_file_id }).catch(() => {});
  revalidar(eventoId);
  return { ok: "Comprovante anexado." };
}

/**
 * Coordenação (ou o mestre do evento) registra as doses consumidas na participação: 1ª, 2ª e,
 * se houver, 3ª, cada uma de 0 a 70 ml. Grava em JSON na inscrição.
 */
export async function salvarDosesAction(eventoId: string, inscricaoId: string, entrada: unknown, baseEntrada: unknown = null): Promise<ResultadoDoses> {
  const g = await exigirGestaoOperacionalDoEvento(eventoId);
  if (g.erro !== undefined) return { erro: g.erro };
  const lido = validarDoses(entrada);
  if ("erro" in lido) return { erro: lido.erro };
  const base = baseEntrada == null ? null : validarDoses(baseEntrada);
  if (base && "erro" in base) return { erro: base.erro };

  const { tablesDB } = createAdminClient();
  const row = (await tablesDB.getRow({ databaseId: DB_ID, tableId: TABLES.inscricoes, rowId: inscricaoId }).catch(() => null)) as unknown as Inscricao | null;
  if (!row || row.evento_id !== eventoId) return { erro: "Inscrição não encontrada neste evento." };
  if (row.situacao === "cancelada") return { erro: "Esta inscrição foi cancelada." };
  // Aplica só o que esta tela mudou sobre o valor atual do banco (outra pessoa pode ter registrado outra dose)
  const mescla = base ? mesclarDoses(lerDoses(row.doses), base.doses, lido.doses) : { doses: lido.doses };
  if ("conflito" in mescla) return conflitoDoses(mescla);
  try {
    await tablesDB.updateRow({ databaseId: DB_ID, tableId: TABLES.inscricoes, rowId: inscricaoId, data: { doses: JSON.stringify(mescla.doses), alterado_por: g.u.id } });
  } catch (e) {
    console.error("Salvar doses:", e instanceof Error ? e.message : e);
    return { erro: "Não foi possível salvar as doses agora." };
  }
  revalidar(eventoId);
  return { ok: "Dosagem salva.", doses: mescla.doses };
}

type ResultadoDoses = Resultado & { doses?: Dose[]; conflito?: boolean };

/** Outra pessoa mudou a mesma dose enquanto esta tela editava: não sobrescreve, devolve o valor atual. */
function conflitoDoses(m: { conflito: Dose["n"]; atual: Dose[] }): ResultadoDoses {
  const ml = m.atual.find((d) => d.n === m.conflito)?.ml ?? 0;
  return { erro: `Outra pessoa acabou de alterar a ${m.conflito}ª dose (${ml} ml). Confira e salve de novo.`, doses: m.atual, conflito: true };
}

/** Coordenação (ou o mestre do evento) marca ou desmarca "1° VEZ": primeira vez da pessoa em um ritual. */
export async function definirPrimeiraVezAction(eventoId: string, inscricaoId: string, valor: boolean): Promise<Resultado> {
  const g = await exigirGestaoOperacionalDoEvento(eventoId);
  if (g.erro !== undefined) return { erro: g.erro };
  const { tablesDB } = createAdminClient();
  const row = (await tablesDB.getRow({ databaseId: DB_ID, tableId: TABLES.inscricoes, rowId: inscricaoId }).catch(() => null)) as unknown as Inscricao | null;
  if (!row || row.evento_id !== eventoId) return { erro: "Inscrição não encontrada neste evento." };
  if (row.situacao === "cancelada") return { erro: "Esta inscrição foi cancelada." };
  try {
    await tablesDB.updateRow({ databaseId: DB_ID, tableId: TABLES.inscricoes, rowId: inscricaoId, data: { primeira_vez: !!valor, alterado_por: g.u.id } });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "";
    console.error("Primeira vez:", msg);
    // A coluna ainda não existe no banco (falta rodar a criação dela)
    if (/Unknown attribute/i.test(msg) && /primeira_vez/.test(msg)) return { erro: "A marca \"1° VEZ\" ainda não está ativa no banco de dados. Avise o administrador." };
    return { erro: "Não foi possível salvar agora." };
  }
  revalidar(eventoId);
  return { ok: valor ? "Marcado como 1° VEZ." : "Marca 1° VEZ removida." };
}

/**
 * Doses de quem é da equipe do ritual (mestres e guardiões escalados), que não tem inscrição:
 * ficam no próprio evento, por pessoa. Mesmas regras e mesma permissão das doses da inscrição.
 */
export async function salvarDosesEquipeAction(eventoId: string, usuarioId: string, entrada: unknown, baseEntrada: unknown = null): Promise<ResultadoDoses> {
  const g = await exigirGestaoOperacionalDoEvento(eventoId);
  if (g.erro !== undefined) return { erro: g.erro };
  const lido = validarDoses(entrada);
  if ("erro" in lido) return { erro: lido.erro };
  const base = baseEntrada == null ? null : validarDoses(baseEntrada);
  if (base && "erro" in base) return { erro: base.erro };

  // Só quem está escalado neste evento
  const candidaturas = await candidaturasDoEvento(eventoId);
  const escalados = new Set([
    ...(g.evento.mestres ?? []), ...(g.evento.guardioes ?? []), ...(g.evento.guardioes_escalados_reuniao ?? []),
    ...candidaturas.filter((c) => c.situacao === "confirmada").map((c) => c.usuario_id),
  ]);
  if (!escalados.has(usuarioId)) return { erro: "Essa pessoa não está na equipe deste ritual." };

  const { tablesDB } = createAdminClient();
  try {
    // Lê o valor mais recente imediatamente antes de gravar (outras pessoas da equipe podem ter mudado)
    const atual = (await tablesDB.getRow({ databaseId: DB_ID, tableId: TABLES.eventos, rowId: eventoId })) as unknown as { doses_equipe?: string | null };
    const todas = lerDosesEquipe(atual.doses_equipe);
    const mescla = base ? mesclarDoses(todas[usuarioId] ?? [], base.doses, lido.doses) : { doses: lido.doses };
    if ("conflito" in mescla) return conflitoDoses(mescla);
    if (mescla.doses.some((d) => d.ml > 0)) todas[usuarioId] = mescla.doses;
    else delete todas[usuarioId];
    await tablesDB.updateRow({ databaseId: DB_ID, tableId: TABLES.eventos, rowId: eventoId, data: { doses_equipe: JSON.stringify(todas), atualizado_por: g.u.id } });
    revalidar(eventoId);
    return { ok: "Dosagem salva.", doses: mescla.doses };
  } catch (e) {
    console.error("Salvar doses da equipe:", e instanceof Error ? e.message : e);
    return { erro: "Não foi possível salvar as doses agora." };
  }
}

/** Coordenação (ou o mestre do evento) exclui o comprovante de uma inscrição (apaga o arquivo). Não muda a situação da contribuição. */
export async function excluirComprovanteAction(eventoId: string, inscricaoId: string): Promise<Resultado> {
  const g = await exigirGestaoOperacionalDoEvento(eventoId);
  if (g.erro !== undefined) return { erro: g.erro };
  const { tablesDB } = createAdminClient();
  const row = (await tablesDB.getRow({ databaseId: DB_ID, tableId: TABLES.inscricoes, rowId: inscricaoId }).catch(() => null)) as unknown as Inscricao | null;
  if (!row || row.evento_id !== eventoId) return { erro: "Inscrição não encontrada neste evento." };
  if (!row.comprovante_file_id) return { ok: "Não havia comprovante." };
  try {
    await tablesDB.updateRow({ databaseId: DB_ID, tableId: TABLES.inscricoes, rowId: inscricaoId, data: { comprovante_file_id: null, alterado_por: g.u.id } });
  } catch (e) {
    console.error("Excluir comprovante:", e instanceof Error ? e.message : e);
    return { erro: "Não foi possível excluir o comprovante agora." };
  }
  await arquivos.deleteFile({ bucketId: COMPROVANTES_BUCKET_ID, fileId: row.comprovante_file_id }).catch(() => {});
  revalidar(eventoId);
  return { ok: "Comprovante excluído." };
}

/** Coordenação (ou o mestre do evento) usa 1 crédito da própria pessoa na inscrição dela (ex.: pacote comprado depois de se inscrever). */
export async function usarCreditoAction(eventoId: string, inscricaoId: string): Promise<Resultado> {
  const g = await exigirGestaoOperacionalDoEvento(eventoId);
  if (g.erro !== undefined) return { erro: g.erro };
  const insc = (await tablesDBInscricao(inscricaoId));
  if (!insc || insc.evento_id !== eventoId) return { erro: "Inscrição não encontrada neste evento." };
  const r = await usarCreditoNaInscricao(g.u.id, inscricaoId);
  revalidar(eventoId);
  return r;
}

/** Coordenação (ou mestre do evento) aplica o bônus anual ao participante elegível, sem lançamento financeiro. */
export async function bonificarAniversarioAction(eventoId: string, inscricaoId: string): Promise<Resultado> {
  const g = await exigirGestaoOperacionalDoEvento(eventoId);
  if (g.erro !== undefined) return { erro: g.erro };
  const insc = await tablesDBInscricao(inscricaoId);
  if (!insc || insc.evento_id !== eventoId) return { erro: "Inscrição não encontrada neste evento." };
  const r = await bonificarParticipanteAniversario(inscricaoId, g.u.id);
  revalidar(eventoId);
  return r;
}

async function tablesDBInscricao(inscricaoId: string) {
  const { tablesDB } = createAdminClient();
  return (await tablesDB.getRow({ databaseId: DB_ID, tableId: TABLES.inscricoes, rowId: inscricaoId }).catch(() => null)) as unknown as Inscricao | null;
}
