"use server";

import { Query } from "node-appwrite";
import { createAdminClient } from "@/lib/appwrite";
import { exigir } from "@/lib/auth";
import { DB_ID, PODE, TABLES } from "@/lib/config";
import { getEvento } from "@/lib/data";
import { inscricoesAvaliadas } from "@/lib/depoimentos";
import { SITE_URL } from "@/lib/site";
import { prefsDe } from "@/lib/usuarios";
import { getConfigWhatsApp } from "@/lib/whatsapp";
import { enviarModeloManual, getModelosWhatsApp, valoresDoEvento } from "@/lib/whatsapp-notificar";
import type { Inscricao } from "@/lib/types";

export type DestinatarioAvaliacao = { inscricaoId: string; nome: string; temTelefone: boolean; avaliou: boolean };

/** Participantes confirmados do ritual, com a marca de quem já avaliou e de quem não tem telefone. */
export async function listarDestinatariosAvaliacao(eventoId: string): Promise<{ destinatarios?: DestinatarioAvaliacao[]; texto?: string; configurado?: boolean; erro?: string }> {
  await exigir(PODE.editarEventos);
  try {
    const { tablesDB, users } = createAdminClient();
    const r = await tablesDB.listRows({ databaseId: DB_ID, tableId: TABLES.inscricoes, queries: [Query.equal("evento_id", eventoId), Query.equal("situacao", "confirmada"), Query.orderAsc("ordem"), Query.limit(500)] });
    const inscricoes = r.rows as unknown as Inscricao[];
    const [avaliadas, modelos, config] = await Promise.all([inscricoesAvaliadas(inscricoes.map((i) => i.$id)), getModelosWhatsApp(), getConfigWhatsApp()]);
    const info = new Map<string, { nome: string; temTelefone: boolean }>();
    const ids = [...new Set(inscricoes.map((i) => i.usuario_id))];
    for (let i = 0; i < ids.length; i += 20) {
      await Promise.all(ids.slice(i, i + 20).map(async (userId) => {
        try {
          const u = await users.get({ userId });
          info.set(userId, { nome: u.name?.trim() || u.email, temTelefone: !!prefsDe(u.prefs).telefone });
        } catch { /* pessoa removida */ }
      }));
    }
    const destinatarios = inscricoes.flatMap((i) => {
      const p = info.get(i.usuario_id);
      return p ? [{ inscricaoId: i.$id, nome: p.nome, temTelefone: p.temTelefone, avaliou: avaliadas.has(i.$id) }] : [];
    }).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
    return { destinatarios, texto: modelos.avaliacao_pedido.texto, configurado: !!(config.chave && config.preferencias.url && config.preferencias.sessaoId) };
  } catch (e) {
    console.error("Destinatários da avaliação:", e instanceof Error ? e.message : e);
    return { erro: "Não foi possível carregar os participantes." };
  }
}

/** Envia o pedido de avaliação a uma inscrição. O intervalo entre envios é controlado pela tela, um por chamada. */
export async function enviarPedidoAvaliacao(eventoId: string, inscricaoId: string): Promise<{ ok?: true; erro?: string }> {
  await exigir(PODE.editarEventos);
  const evento = await getEvento(eventoId);
  if (!evento) return { erro: "Evento não encontrado." };
  const { tablesDB } = createAdminClient();
  let inscricao: Inscricao;
  try {
    inscricao = await tablesDB.getRow({ databaseId: DB_ID, tableId: TABLES.inscricoes, rowId: inscricaoId }) as unknown as Inscricao;
  } catch {
    return { erro: "Inscrição não encontrada." };
  }
  if (inscricao.evento_id !== eventoId || inscricao.situacao !== "confirmada") return { erro: "Essa inscrição não é de um participante confirmado deste ritual." };
  const r = await enviarModeloManual("avaliacao_pedido", inscricao.usuario_id, {
    ...(await valoresDoEvento(evento)),
    link_inscricoes: `${SITE_URL}/minha-conta?aba=proximos#historico`,
    link_avaliacao: `${SITE_URL}/minha-conta/participacao/${inscricao.$id}`,
  });
  return "ok" in r ? { ok: true } : { erro: r.erro };
}
