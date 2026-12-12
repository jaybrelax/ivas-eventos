"use server";

import { corDaCapa } from "@/lib/cor";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { ID } from "node-appwrite";
import { z } from "zod";
import { createAdminClient } from "@/lib/appwrite";
import { exigirGestaoDoEvento } from "@/lib/gestao-evento";
import { exigir, pode } from "@/lib/auth";
import { BUCKET_ID, DB_ID, PODE, TABLES } from "@/lib/config";
import { devolverCreditosDoEvento } from "@/lib/creditos";
import { getEvento, listarTags, listarTipos } from "@/lib/data";
import { conferirImagem } from "@/lib/imagem";
import { arquivoOtimizado } from "@/lib/imagem-servidor";
import { lerValor } from "@/lib/pagamento-regras";
import { listarEquipe } from "@/lib/usuarios";
import type { Pessoa } from "@/lib/types";
import { comNumeracao, isConflito } from "@/lib/ritual";
import { incluirNaReuniao, registrarConfirmacoesDaEquipe, VAGAS_PADRAO, reorganizar } from "@/lib/guarnicao";
import { aplicarRenumeracao, planejarRenumeracao } from "@/lib/renumerar";
import { arquivos } from "@/lib/arquivos";

const esquema = z.object({
  titulo: z.string().trim().min(1, "Informe o título").max(80, "Título com no máximo 80 caracteres"),
  data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida"),
  hora_inicio: z.string().regex(/^\d{2}:\d{2}$/, "Horário inválido"),
  tipo_id: z.string().min(1, "Escolha o tipo"),
  endereco_id: z.string().optional(),
  endereco_livre: z.string().trim().max(255).optional(),
  descricao: z.string().trim().max(5000).optional(),
});

export type EstadoForm = { erro?: string } | undefined;

function inteiroOuNull(v: FormDataEntryValue | null) {
  const n = Number(String(v ?? "").trim());
  return Number.isInteger(n) && n > 0 ? n : null;
}

export async function salvarEvento(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const id = String(form.get("id") ?? "") || null;
  // Criar evento: só coordenação e admin. Editar: também o mestre escalado naquele evento.
  let u: Awaited<ReturnType<typeof exigir>>;
  if (id) {
    const g = await exigirGestaoDoEvento(id);
    if (g.erro !== undefined) return { erro: g.erro };
    u = g.u;
  } else {
    u = await exigir(PODE.editarEventos);
  }

  const p = esquema.safeParse(Object.fromEntries(form));
  if (!p.success) return { erro: p.error.issues[0]?.message ?? "Dados inválidos" };
  const d = p.data;

  const usaLivre = d.endereco_id === "__livre";
  if (usaLivre && !d.endereco_livre) return { erro: "Digite o endereço" };
  if (!usaLivre && !d.endereco_id) return { erro: "Escolha o endereço" };

  const [tipos, equipe, todasTags] = await Promise.all([listarTipos(), listarEquipe(), listarTags()]);
  const tipo = tipos.find((t) => t.$id === d.tipo_id);
  if (!tipo) return { erro: "Tipo de evento não encontrado" };
  // Só aceita usuários que existem e têm a função certa nos rituais.
  const escalados = (campo: string, funcao?: Pessoa["funcao"]) => {
    const validos = new Set(equipe.filter((p) => !funcao || p.funcao === funcao).map((p) => p.$id));
    return [...new Set(form.getAll(campo).map(String))].filter((id) => validos.has(id));
  };

  // Guarnição: os campos só vêm no formulário de tipos que contam como ritual.
  const vagas = (campo: string) => {
    const n = Number(form.get(campo));
    return Number.isInteger(n) && n >= 0 && n <= 50 ? n : VAGAS_PADRAO;
  };
  const guarnicao = form.has("vagas_guardioes")
    ? { vagas_guardioes: vagas("vagas_guardioes"), vagas_guardias: vagas("vagas_guardias") }
    : {};
  // Participantes: campos só vêm no formulário de tipos abertos ao público (e não fechados para guardiões).
  const aceitaParticipantes = tipo.aberto_publico && !tipo.fechado_guardioes;
  const participantes = aceitaParticipantes
    ? { vagas_participantes: Math.min(1000, Math.max(0, Math.trunc(Number(form.get("vagas_participantes"))) || 30)) }
    : {};
  // "Aceitar candidaturas/inscrições" é um campo só, usado tanto pela guarnição quanto pelos participantes;
  // só é lido quando algum dos dois blocos (que o exibem) estava presente no formulário.
  const guarnicaoNoEvento = !tipo.conta_como_ritual && !tipo.fechado_guardioes && form.get("guarnicao_ativa") === "on";
  const mostrouToggleAbertas = tipo.conta_como_ritual || aceitaParticipantes || guarnicaoNoEvento;
  const toggleAbertas = mostrouToggleAbertas ? { candidaturas_abertas: form.get("candidaturas_abertas") === "on" } : {};
  // Contribuição própria do ritual: "padrao" = null (segue as Configurações), "franca" = 0, "proprio" = valor digitado.
  let contribuicao: { valor_contribuicao: number | null } | Record<string, never> = {};
  if (tipo.conta_como_ritual && form.has("contribuicao_modo")) {
    const modo = String(form.get("contribuicao_modo"));
    let valor: number | null = null;
    if (modo === "franca") valor = 0;
    else if (modo === "proprio") {
      const lido = lerValor(form.get("valor_contribuicao"));
      if ("erro" in lido) return { erro: lido.erro };
      if (lido.valor === null) return { erro: "Informe o valor da contribuição deste ritual ou escolha outra opção." };
      valor = lido.valor;
    }
    contribuicao = { valor_contribuicao: valor };
  }
  const dados = {
    ...guarnicao,
    ...contribuicao,
    ...participantes,
    ...toggleAbertas,
    ...(!tipo.conta_como_ritual && !tipo.fechado_guardioes ? { guarnicao_ativa: guarnicaoNoEvento } : {}),
    titulo: d.titulo,
    data: d.data,
    hora_inicio: d.hora_inicio,
    tipo_id: d.tipo_id,
    // Só tags que existem (sem repetir), na ordem em que foram cadastradas
    tags: todasTags.filter((t) => form.getAll("tags").map(String).includes(t.$id)).map((t) => t.$id),
    destaque: form.get("destaque") === "on",
    descricao: d.descricao || null,
    endereco_id: usaLivre ? null : d.endereco_id!,
    endereco_livre: usaLivre ? d.endereco_livre! : null,
    mostrar_banner: form.get("mostrar_banner") === "on",
    mestres: escalados("mestres", "mestre"),
    ...(tipo.fechado_guardioes ? { guardioes_escalados_reuniao: escalados("guardioes_escalados_reuniao"), exige_contribuicao: form.get("exige_contribuicao") === "on" } : {}),
    atualizado_por: u.id,
  };
  const ano = Number(d.data.slice(0, 4));
  const { tablesDB } = createAdminClient();
  const base = { databaseId: DB_ID, tableId: TABLES.eventos };
  const atual = id ? await getEvento(id) : null;
  if (id && !atual) return { erro: "Evento não encontrado" };
  // "Valor padrão" (null) só é gravado se a linha já tem a coluna: evita erro antes da migração do banco.
  // O mesmo para "guarnicao_ativa": desligada só é gravada se a linha já tem a coluna.
  if ((dados as { guarnicao_ativa?: boolean }).guarnicao_ativa === false && !(atual && "guarnicao_ativa" in atual)) {
    delete (dados as { guarnicao_ativa?: boolean }).guarnicao_ativa;
  }
  if (!(dados as { valor_contribuicao?: number | null }).valor_contribuicao && (dados as { valor_contribuicao?: number | null }).valor_contribuicao !== 0 && !(atual && "valor_contribuicao" in atual)) {
    delete (dados as { valor_contribuicao?: number | null }).valor_contribuicao;
  }

  if (tipo.fechado_guardioes && atual) {
    const selecionados = new Set(dados.guardioes_escalados_reuniao ?? []);
    Object.assign(dados, { guardioes: (atual.guardioes ?? []).filter((id) => selecionados.has(id)) });
    const removidos = [...(atual.mestres ?? []), ...(atual.guardioes_escalados_reuniao ?? []), ...(atual.guardioes ?? [])].filter((id) => !dados.mestres.includes(id) && !selecionados.has(id));
    await registrarConfirmacoesDaEquipe(atual, removidos, u.id, 0);
  }

  // Imagem de capa: nova, removida ou mantida.
  const capa = form.get("capa");
  const capaAntiga = atual?.capa_file_id ?? null;
  let capaApagar: string | null = null;
  let capaNova: string | null = null;
  if (capa instanceof File && capa.size > 0) {
    const invalida = conferirImagem(capa, "capa");
    if (invalida) return { erro: invalida };
    try {
      const { input, bytes } = await arquivoOtimizado(capa, capa.name, "capa");
      const novo = await arquivos.createFile({ bucketId: BUCKET_ID, fileId: ID.unique(), file: input });
      capaNova = novo.$id;
      // A cor predominante vira o degradê do topo da página pública
      Object.assign(dados, { capa_file_id: capaNova, cor_capa: await corDaCapa(bytes) });
      capaApagar = capaAntiga;
    } catch (e) {
      console.error(e);
      return { erro: "Não foi possível enviar a capa. Use uma imagem PNG, JPG ou WEBP." };
    }
  } else if (form.get("remover_capa") === "on" && capaAntiga) {
    Object.assign(dados, { capa_file_id: null, cor_capa: null });
    capaApagar = capaAntiga;
  }

  let salvoId = id;
  try {
    if (!id) {
      const rowId = ID.unique();
      salvoId = rowId;
      const criar = (extra: object = {}) =>
        tablesDB.createRow({ ...base, rowId, data: { ...dados, ...extra, criado_por: u.id } });
      if (tipo.conta_como_ritual) await comNumeracao(ano, (n) => criar(n));
      else await criar();
    } else {
      if (!atual) return { erro: "Evento não encontrado" };
      const atualizar = (extra: object = {}) => tablesDB.updateRow({ ...base, rowId: id, data: { ...dados, ...extra } });

      if (tipo.conta_como_ritual) {
        const manualGeral = pode(u, PODE.editarNumeracao) ? inteiroOuNull(form.get("ritual_numero_geral")) : null;
        const manualAno = pode(u, PODE.editarNumeracao) ? inteiroOuNull(form.get("ritual_numero_ano")) : null;
        if (!atual.ritual_numero_geral) {
          // Passou a ser ritual agora: ganha o próximo número livre.
          await comNumeracao(ano, (n) => atualizar(n));
        } else if (manualGeral || manualAno) {
          await atualizar({
            ritual_numero_geral: manualGeral ?? atual.ritual_numero_geral,
            ritual_numero_ano: manualAno ?? atual.ritual_numero_ano,
            ritual_ano: atual.ritual_ano ?? ano,
          });
        } else {
          await atualizar();
        }
      } else {
        // Deixou de ser ritual: libera a numeração.
        await atualizar({ ritual_numero_geral: null, ritual_ano: null, ritual_numero_ano: null });
      }
    }
  } catch (e) {
    // Não deixa a imagem nova órfã no bucket se a linha não foi salva.
    if (capaNova) await arquivos.deleteFile({ bucketId: BUCKET_ID, fileId: capaNova }).catch(() => {});
    if (isConflito(e)) return { erro: "Esse número de ritual já está em uso por outro evento." };
    console.error(e);
    return { erro: "Não foi possível salvar. Tente de novo." };
  }
  if (tipo.fechado_guardioes && salvoId) {
    const salvo = await getEvento(salvoId);
    const anteriores = new Set([...(atual?.mestres ?? []), ...(atual?.guardioes_escalados_reuniao ?? []), ...(atual?.guardioes ?? [])]);
    if (salvo) await registrarConfirmacoesDaEquipe(salvo, [...(salvo.mestres ?? []), ...(salvo.guardioes_escalados_reuniao ?? [])].filter((id) => !anteriores.has(id)), u.id).catch((e) => console.error("Confirmações automáticas da escala", e));
  }
  if (capaApagar) await arquivos.deleteFile({ bucketId: BUCKET_ID, fileId: capaApagar }).catch(() => {});

  // Mudou o limite de vagas: confirma da lista de espera ou devolve o excedente para a espera.
  if (id) {
    const salvo = await getEvento(id);
    if (salvo && !tipo.fechado_guardioes) await reorganizar(salvo, u.id).catch((e) => console.error(e));
    revalidatePath(`/admin/eventos/${id}`);
    revalidatePath(`/admin/eventos/${id}/editar`);
    revalidatePath("/admin/guarnicao");
  }
  revalidatePath("/admin/eventos");
  // Depois de salvar, volta para a visualização do evento (novo ou editado)
  redirect(salvoId ? `/admin/eventos/${salvoId}?ok=salvo` : `/admin/eventos?mes=${d.data.slice(0, 7)}&ok=salvo`);
}

/**
 * Define os mestres escalados no evento (pop-up "Gerenciar" da página do evento). Só aceita
 * pessoas com a função Mestre. Em reuniões, entrar ou sair da escala atualiza a presença automática,
 * como no salvar do formulário.
 */
export async function definirMestresAction(eventoId: string, ids: string[]): Promise<{ ok?: string; erro?: string }> {
  const g = await exigirGestaoDoEvento(eventoId);
  if (g.erro !== undefined) return { erro: g.erro };
  const { u, evento } = g;
  const [equipe, tipos] = await Promise.all([listarEquipe(), listarTipos()]);
  const validos = new Set(equipe.filter((p) => p.funcao === "mestre").map((p) => p.$id));
  const mestres = [...new Set(ids.map(String))].filter((id) => validos.has(id));
  const antes = evento.mestres ?? [];

  const { tablesDB } = createAdminClient();
  await tablesDB.updateRow({ databaseId: DB_ID, tableId: TABLES.eventos, rowId: eventoId, data: { mestres, atualizado_por: u.id } });

  const tipo = tipos.find((t) => t.$id === evento.tipo_id);
  if (tipo?.fechado_guardioes) {
    const equipeReuniao = new Set([...(evento.guardioes_escalados_reuniao ?? []), ...(evento.guardioes ?? [])]);
    const removidos = antes.filter((id) => !mestres.includes(id) && !equipeReuniao.has(id));
    const novos = mestres.filter((id) => !antes.includes(id) && !equipeReuniao.has(id));
    await registrarConfirmacoesDaEquipe(evento, removidos, u.id, 0).catch((e) => console.error("Escala de mestres (saída)", e));
    const salvo = await getEvento(eventoId);
    if (salvo && novos.length) await registrarConfirmacoesDaEquipe(salvo, novos, u.id).catch((e) => console.error("Escala de mestres (entrada)", e));
  }
  revalidatePath(`/admin/eventos/${eventoId}`);
  revalidatePath(`/admin/eventos/${eventoId}/editar`);
  revalidatePath("/admin/eventos");
  return { ok: mestres.length ? `${mestres.length} ${mestres.length === 1 ? "mestre escalado" : "mestres escalados"}.` : "Nenhum mestre escalado." };
}

/** Escala guardiões da reunião sem alterar a presença de quem sai da equipe do dia. */
export async function definirGuardioesReuniaoAction(eventoId: string, ids: string[]): Promise<{ ok?: string; erro?: string }> {
  const g = await exigirGestaoDoEvento(eventoId);
  if (g.erro !== undefined) return { erro: g.erro };
  const { u, evento } = g;
  const [equipe, tipos] = await Promise.all([listarEquipe(), listarTipos()]);
  if (!tipos.find((t) => t.$id === evento.tipo_id)?.fechado_guardioes) return { erro: "Este evento não é uma reunião." };
  const validos = new Set(equipe.filter((p) => !p.mock).map((p) => p.$id));
  if (ids.some((id) => !validos.has(id))) return { erro: "Há pessoas inválidas na seleção." };
  const selecionados = [...new Set(ids)];
  const anteriores = new Set([...(evento.guardioes_escalados_reuniao ?? []), ...(evento.guardioes ?? [])]);
  const mestres = new Set(evento.mestres ?? []);
  const removidos = [...anteriores].filter((id) => !selecionados.includes(id) && !mestres.has(id));
  const novos = selecionados.filter((id) => !anteriores.has(id) && !mestres.has(id));
  try {
    if (removidos.length) await registrarConfirmacoesDaEquipe(evento, removidos, u.id, 0);
    const { tablesDB } = createAdminClient();
    await tablesDB.updateRow({ databaseId: DB_ID, tableId: TABLES.eventos, rowId: eventoId, data: {
      guardioes_escalados_reuniao: selecionados,
      guardioes: (evento.guardioes ?? []).filter((id) => selecionados.includes(id)),
      atualizado_por: u.id,
    } });
    const salvo = await getEvento(eventoId);
    if (salvo && novos.length) await registrarConfirmacoesDaEquipe(salvo, novos, u.id);
  } catch (e) {
    console.error("Escala de guardiões da reunião:", e);
    return { erro: "Não foi possível salvar a escala. Atualize a página e tente novamente." };
  }
  revalidatePath(`/admin/eventos/${eventoId}`);
  revalidatePath(`/admin/eventos/${eventoId}/editar`);
  revalidatePath("/admin/eventos");
  return { ok: `${selecionados.length} ${selecionados.length === 1 ? "pessoa escalada" : "pessoas escaladas"}.` };
}

/** Inclui na presença da reunião um mestre ou guardião ainda não confirmado. */
export async function incluirPresencaReuniaoAction(eventoId: string, usuarioId: string): Promise<{ ok?: string; erro?: string }> {
  const g = await exigirGestaoDoEvento(eventoId);
  if (g.erro !== undefined) return { erro: g.erro };
  const [tipos, equipe] = await Promise.all([listarTipos(), listarEquipe()]);
  if (!tipos.find((t) => t.$id === g.evento.tipo_id)?.fechado_guardioes) return { erro: "Este evento não é uma reunião." };
  const pessoa = equipe.find((p) => p.$id === usuarioId && !p.mock && (p.funcao === "mestre" || p.funcao === "guardiao"));
  if (!pessoa) return { erro: "Pessoa não disponível para esta reunião." };
  try {
    const resultado = await incluirNaReuniao(g.evento, { id: pessoa.$id, sexo: pessoa.sexo }, g.u.id);
    if (resultado.ok) revalidatePath(`/admin/eventos/${eventoId}`);
    return resultado;
  } catch (e) {
    console.error("Incluir presença na reunião:", e);
    return { erro: "Não foi possível adicionar esta pessoa. Tente novamente." };
  }
}

export async function excluirEvento(form: FormData) {
  const u = await exigir(["admin"]);
  const id = String(form.get("id"));
  const { tablesDB } = createAdminClient();
  const evento = await getEvento(id);
  // Os créditos gastos nas inscrições deste evento voltam para os donos
  await devolverCreditosDoEvento(id, u.id).catch((e) => console.error("Devolver créditos do evento:", e instanceof Error ? e.message : e));
  await tablesDB.deleteRow({ databaseId: DB_ID, tableId: TABLES.eventos, rowId: id });
  if (evento?.capa_file_id) await arquivos.deleteFile({ bucketId: BUCKET_ID, fileId: evento.capa_file_id }).catch(() => {});
  revalidatePath("/admin/eventos");
  redirect("/admin/eventos?ok=excluido");
}

/** Prévia da renumeração dos rituais seguintes a este (não grava nada). */
export async function previaRenumeracao(eventoId: string) {
  await exigir(PODE.editarNumeracao);
  return planejarRenumeracao(eventoId);
}

/** Renumera os rituais seguintes a este, em ordem de data (recalcula na hora, sem confiar na prévia do navegador). */
export async function renumerarProximos(eventoId: string): Promise<{ erro: string } | { ok: string }> {
  await exigir(PODE.editarNumeracao);
  const plano = await planejarRenumeracao(eventoId);
  if (!plano.ok) return { erro: plano.erro };
  try {
    const n = await aplicarRenumeracao(plano);
    revalidatePath("/", "layout");
    return { ok: n ? `${n} ${n === 1 ? "ritual renumerado" : "rituais renumerados"}.` : "A numeração já estava na ordem." };
  } catch (e) {
    console.error(e);
    return { erro: "Não foi possível renumerar. Confira a lista de eventos e tente de novo." };
  }
}

