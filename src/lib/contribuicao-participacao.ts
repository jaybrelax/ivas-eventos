import "server-only";
import { Query } from "node-appwrite";
import { createAdminClient } from "./appwrite";
import { TABLES } from "./config";
import { listar } from "./data";
import { rotuloCredito } from "./creditos-regras";
import type { Credito, Inscricao, Pacote } from "./types";

export type StatusContribuicao = "pendente" | "verificar" | "confirmado" | "isento" | "bonus";

export type DetalheContribuicao = {
  status: StatusContribuicao;
  /** Linha de texto do que foi usado: "Pix", "Dinheiro", "Crédito de pacote"... */
  titulo: string;
  forma: "Pix" | "Dinheiro" | null;
  valor: number | null;
  /** Comprovante que o dono pode abrir (da inscrição, ou do pacote quando ele mesmo comprou). */
  comprovanteId: string | null;
  credito: {
    rotulo: string;
    origemCredito: string;
    pacoteNome: string;
    pacoteQuantidade: number;
    pacoteOrigem: string;
    /** Data já formatada (dd/mm/aaaa, fuso de Brasília). */
    pacoteData: string;
  } | null;
};

const STATUS_PACOTE: Record<Pacote["situacao"], StatusContribuicao> = { pendente: "pendente", informado: "verificar", pago: "confirmado", cancelado: "pendente" };

async function nomeDe(id: string): Promise<string> {
  try {
    const { users } = createAdminClient();
    const conta = await users.get({ userId: id });
    return conta.name || "outra pessoa";
  } catch {
    return "outra pessoa";
  }
}

/** Monta o que o participante vê em "Minha contribuição": status, forma, comprovante e, com crédito, a origem do crédito e do pacote. */
export async function detalheDaContribuicao(inscricao: Inscricao, usuarioId: string): Promise<DetalheContribuicao> {
  const base = { valor: inscricao.valor, comprovanteId: inscricao.comprovante_file_id, credito: null, forma: null } as const;

  if (inscricao.pagamento === "credito") {
    const [credito] = inscricao.credito_id ? await listar<Credito>(TABLES.creditos, [Query.equal("$id", inscricao.credito_id), Query.limit(1)]) : [];
    const [pacote] = credito ? await listar<Pacote>(TABLES.pacotes, [Query.equal("$id", credito.pacote_id), Query.limit(1)]) : [];
    if (!credito || !pacote) return { ...base, status: "confirmado", titulo: "Crédito de pacote", valor: null };

    let origemCredito = "Do seu pacote";
    if (credito.cedido_de) origemCredito = `Recebido de ${await nomeDe(credito.cedido_de)}`;
    else if (credito.comprador_id !== usuarioId) origemCredito = `Comprado originalmente por ${await nomeDe(credito.comprador_id)}`;

    return {
      ...base,
      status: STATUS_PACOTE[pacote.situacao] ?? "confirmado",
      titulo: "Crédito de pacote",
      valor: null,
      // O comprovante do pacote só abre para quem comprou
      comprovanteId: pacote.usuario_id === usuarioId ? pacote.comprovante_file_id : null,
      credito: {
        rotulo: rotuloCredito(credito.numero, pacote.quantidade),
        origemCredito,
        pacoteNome: pacote.nome ?? "Pacote de créditos",
        pacoteQuantidade: pacote.quantidade,
        pacoteOrigem: pacote.origem === "equipe" ? "Lançado pela coordenação" : "Comprado pelo participante",
        pacoteData: new Date(pacote.pago_em ?? pacote.informado_em ?? pacote.$createdAt).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }),
      },
    };
  }

  if (inscricao.pagamento === "aniversario") return { ...base, status: "bonus", titulo: "Bônus de aniversário", valor: null };
  if (inscricao.pagamento === "isento") return { ...base, status: "isento", titulo: "Isenta", valor: null };

  const forma = inscricao.pagamento === "na_hora" ? "Dinheiro" : inscricao.forma_pagamento === "pix" ? "Pix" : inscricao.forma_pagamento === "dinheiro" ? "Dinheiro" : null;
  if (inscricao.pagamento === "pago") return { ...base, status: "confirmado", titulo: "Contribuição confirmada", forma };
  if (inscricao.pagamento === "informado") return { ...base, status: "verificar", titulo: "Contribuição informada", forma };
  if (inscricao.pagamento === "na_hora") return { ...base, status: "pendente", titulo: "Prevista para o dia", forma };
  return { ...base, status: "pendente", titulo: "Contribuição pendente", forma };
}
