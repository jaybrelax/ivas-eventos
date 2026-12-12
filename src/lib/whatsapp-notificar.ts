import "server-only";
import { after } from "next/server";
import { Query } from "node-appwrite";
import { createAdminClient } from "./appwrite";
import { DB_ID, TABLES, WHATSAPP_ROW_ID } from "./config";
import { getInstituto, listarTipos } from "./data";
import { dataPorExtenso } from "./format";
import { SITE_URL } from "./site";
import { valorDoEvento } from "./pagamento-regras";
import { prefsDe } from "./usuarios";
import { enviarTexto, enviarTextoPara, getConfigWhatsApp, normalizarNumero } from "./whatsapp";
import { lerModelosWhatsApp, preencherModelo, type GatilhoWhatsApp, type ModelosWhatsApp } from "./whatsapp-modelos";
import type { ChavePix, Endereco, Evento, FormaPagamento, Inscricao, SituacaoPagamento } from "./types";

/** Modelos salvos (ou os padrões, todos desligados). Só servidor. */
export async function getModelosWhatsApp(): Promise<ModelosWhatsApp> {
  const { tablesDB } = createAdminClient();
  try {
    const row = await tablesDB.getRow({ databaseId: DB_ID, tableId: TABLES.instituto, rowId: WHATSAPP_ROW_ID });
    return lerModelosWhatsApp((row as unknown as { mensagens_whatsapp?: string | null }).mensagens_whatsapp);
  } catch {
    return lerModelosWhatsApp(null);
  }
}

type Valores = Record<string, string | number | null | undefined>;

/** Envia a mensagem do gatilho para a pessoa, se o envio geral e o gatilho estiverem ligados e ela tiver telefone. */
export async function notificarWhatsApp(gatilho: GatilhoWhatsApp, usuarioId: string, valores: Valores = {}) {
  const [{ chave, preferencias }, modelos] = await Promise.all([getConfigWhatsApp(), getModelosWhatsApp()]);
  const modelo = modelos[gatilho];
  if (!preferencias.ativo || !chave || !modelo.ativo) return;
  const { users } = createAdminClient();
  const [usuario, prefs, instituto] = await Promise.all([
    users.get({ userId: usuarioId }),
    users.getPrefs({ userId: usuarioId }),
    getInstituto().catch(() => null),
  ]);
  const telefone = prefsDe(prefs).telefone;
  if (!telefone) return;
  const nome = usuario.name?.trim() || "";
  const texto = preencherModelo(modelo.texto, {
    nome, primeiro_nome: nome.split(/\s+/)[0] ?? "", instituto: instituto?.nome_curto || instituto?.nome || "",
    ...valores,
  });
  if (!texto) return;
  const r = await enviarTexto(telefone, texto);
  if (r.ignorado) console.warn(`WhatsApp (${gatilho}) não enviado: ${r.motivo}.`);
}

/**
 * Envio manual de um modelo (ex.: pedido de avaliação). Ignora as chaves de liga/desliga, porque a pessoa da equipe
 * escolheu enviar; precisa só de endereço, chave e sessão salvos. Devolve o erro em vez de lançar.
 */
export async function enviarModeloManual(gatilho: GatilhoWhatsApp, usuarioId: string, valores: Valores = {}): Promise<{ ok: true } | { erro: string }> {
  try {
    const [{ chave, preferencias: p }, modelos] = await Promise.all([getConfigWhatsApp(), getModelosWhatsApp()]);
    if (!chave || !p.url || !p.sessaoId) return { erro: "Configure o endereço, a chave e a sessão do WhatsApp em Configurações." };
    const { users } = createAdminClient();
    const [usuario, prefs, instituto] = await Promise.all([users.get({ userId: usuarioId }), users.getPrefs({ userId: usuarioId }), getInstituto().catch(() => null)]);
    const numero = prefsDe(prefs).telefone ? normalizarNumero(prefsDe(prefs).telefone!, p.ddiPadrao) : null;
    if (!numero) return { erro: "Sem telefone válido no cadastro." };
    const nome = usuario.name?.trim() || "";
    const corpo = preencherModelo(modelos[gatilho].texto, {
      nome, primeiro_nome: nome.split(/\s+/)[0] ?? "", instituto: instituto?.nome_curto || instituto?.nome || "", ...valores,
    });
    if (!corpo) return { erro: "A mensagem está vazia." };
    await enviarTextoPara({ url: p.url, chave }, p.sessaoId, numero, p.assinatura ? `${corpo}\n\n${p.assinatura}` : corpo);
    return { ok: true };
  } catch (e) {
    return { erro: e instanceof Error ? e.message : "Não foi possível enviar." };
  }
}

/** Agenda o envio para depois da resposta: o WhatsApp nunca atrasa nem derruba o fluxo da pessoa. */
export function agendarWhatsApp(gatilho: GatilhoWhatsApp, usuarioId: string, valores: Valores | (() => Promise<Valores | null>) = {}) {
  const tarefa = async () => {
    try {
      const v = typeof valores === "function" ? await valores() : valores;
      if (v) await notificarWhatsApp(gatilho, usuarioId, v);
    } catch (e) {
      console.error(`WhatsApp (${gatilho}) falhou:`, e instanceof Error ? e.message : e);
    }
  };
  try { after(tarefa); } catch { void tarefa(); }
}

/** Variáveis do evento: título, data por extenso, hora, local e link. */
export async function valoresDoEvento(evento: Evento): Promise<Valores> {
  let local = evento.endereco_livre?.trim() || "";
  if (!local && evento.endereco_id) {
    try {
      const { tablesDB } = createAdminClient();
      const e = await tablesDB.getRow({ databaseId: DB_ID, tableId: TABLES.enderecos, rowId: evento.endereco_id }) as unknown as Endereco;
      local = [e.apelido, e.endereco].filter(Boolean).join(" · ");
    } catch { /* sem local */ }
  }
  const tipo = (await listarTipos().catch(() => [])).find((t) => t.$id === evento.tipo_id)?.nome ?? "";
  const link = evento.ritual_numero_geral ? `${SITE_URL}/ritual/${evento.ritual_numero_geral}` : `${SITE_URL}/eventos/${evento.$id}`;
  return { evento: evento.titulo, numero_ritual: evento.ritual_numero_geral ?? "", tipo_evento: tipo, data: dataPorExtenso(evento.data), hora: evento.hora_inicio?.slice(0, 5) ?? "", local, link };
}

/** Inscrição ativa (não cancelada) da pessoa no evento. */
async function inscricaoAtiva(eventoId: string, usuarioId: string): Promise<Inscricao | null> {
  const { tablesDB } = createAdminClient();
  const r = await tablesDB.listRows({ databaseId: DB_ID, tableId: TABLES.inscricoes, queries: [Query.equal("evento_id", eventoId), Query.equal("usuario_id", usuarioId), Query.notEqual("situacao", "cancelada"), Query.limit(1)] });
  return (r.rows[0] as unknown as Inscricao | undefined) ?? null;
}

/** Situação da inscrição (confirmada ou espera) e do pagamento, logo depois de a pessoa se inscrever. */
export async function estadoDaInscricao(eventoId: string, usuarioId: string): Promise<{ situacao: string; pagamento: string } | null> {
  const i = await inscricaoAtiva(eventoId, usuarioId);
  return i ? { situacao: i.situacao, pagamento: i.pagamento } : null;
}

const BRL = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

const ROTULO_PAGAMENTO: Record<SituacaoPagamento, string> = {
  pendente: "pendente", informado: "informado, aguardando conferência", pago: "confirmada", isento: "isenta",
  na_hora: "no dia do ritual", credito: "paga com crédito de pacote", aniversario: "bônus de aniversário",
};
const ROTULO_FORMA: Record<FormaPagamento, string> = { pix: "Pix", dinheiro: "dinheiro", pacote: "crédito de pacote" };

/** Variáveis do evento mais as da contribuição (situação, valor, forma, Pix, saldo de créditos e uma frase pronta). */
export async function valoresDaInscricao(evento: Evento, usuarioId: string): Promise<Valores> {
  const { tablesDB } = createAdminClient();
  const [base, inscricao, instituto, chaves, saldo] = await Promise.all([
    valoresDoEvento(evento),
    inscricaoAtiva(evento.$id, usuarioId),
    getInstituto().catch(() => null),
    tablesDB.listRows({ databaseId: DB_ID, tableId: TABLES.pix, queries: [Query.limit(20)] }).then((r) => r.rows as unknown as ChavePix[]).catch(() => []),
    // Import tardio: creditos.ts também importa este arquivo
    import("./creditos").then((m) => m.saldoDoUsuario(usuarioId)).then((s) => s.disponiveis).catch(() => null),
  ]);
  const situacao: SituacaoPagamento = inscricao?.pagamento ?? "pendente";
  const numero = typeof inscricao?.valor === "number" && inscricao.valor > 0 ? inscricao.valor : valorDoEvento(evento, instituto?.valor_contribuicao);
  const valor = typeof numero === "number" && numero > 0 ? BRL.format(numero) : "";
  const forma = situacao === "credito" ? "pacote" : inscricao?.forma_pagamento ?? null;
  const pix = chaves.find((c) => c.padrao) ?? chaves[0];
  const chavePix = pix ? `${pix.chave}${pix.favorecido ? ` (${pix.favorecido})` : ""}` : "";
  const creditos = typeof saldo === "number" ? `${saldo} crédito${saldo === 1 ? "" : "s"}` : "";
  const aviso = {
    pendente: `Sua contribuição${valor ? ` de ${valor}` : ""} está pendente.${chavePix ? ` Você pode pagar por Pix: ${chavePix}.` : ""}`,
    informado: "Recebemos a informação do seu pagamento. A coordenação vai conferir.",
    pago: "Sua contribuição está confirmada. Obrigado!",
    credito: `Sua contribuição foi paga com 1 crédito do seu pacote.${creditos ? ` Saldo: ${creditos}.` : ""}`,
    na_hora: `Você vai contribuir no dia do ritual${valor ? ` (${valor})` : ""}.`,
    isento: "Você está isento(a) da contribuição neste ritual.",
    aniversario: "Sua participação é um presente de aniversário: não há contribuição. 🎉",
  }[situacao];
  return {
    ...base,
    aviso_pagamento: aviso, pagamento: ROTULO_PAGAMENTO[situacao], valor_contribuicao: valor,
    forma_pagamento: forma ? ROTULO_FORMA[forma] : "", chave_pix: chavePix, saldo_creditos: typeof saldo === "number" ? String(saldo) : "",
  };
}
export function valoresDoPacote(p: { nome: string | null; quantidade: number; valor: number | null }): Valores {
  return { pacote: p.nome ?? "de créditos", quantidade: p.quantidade, valor: typeof p.valor === "number" ? BRL.format(p.valor) : "" };
}
