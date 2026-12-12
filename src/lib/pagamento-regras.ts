/**
 * Regras puras da contribuição (sem banco): o que a coordenação pode marcar a partir de cada situação
 * e como validar o valor. Testadas em scripts/pagamento-regras.test.mjs.
 */
import type { SituacaoInscricao, SituacaoPagamento } from "./types";

/** Forma de pagamento aceita ao confirmar na mão (pacote usa crédito, por outro caminho). */
export type FormaManual = "pix" | "dinheiro";

/** Forma vinda do formulário: só "pix" ou "dinheiro". */
export function lerForma(bruto: unknown): { forma: FormaManual } | { erro: string } {
  const f = String(bruto ?? "").trim().toLowerCase();
  if (f === "pix" || f === "dinheiro") return { forma: f };
  return { erro: "Escolha a forma de pagamento: Pix, dinheiro ou pacote." };
}

/** Teto de sanidade para um valor digitado (evita erro de digitação como 15000 em vez de 150,00). */
export const VALOR_MAXIMO = 10_000;

export type DestinoCoordenacao = "pago" | "isento" | "pendente";

/** A coordenação só mexe na contribuição de inscrição ativa e só para uma situação diferente da atual. */
export function transicaoPermitida(
  atual: { situacao: SituacaoInscricao; pagamento: SituacaoPagamento },
  destino: DestinoCoordenacao,
): string | null {
  if (atual.situacao === "cancelada") return "Esta inscrição foi cancelada: a contribuição não pode mais ser alterada.";
  if (atual.pagamento === destino) {
    return { pago: "Esta contribuição já está confirmada.", isento: "Esta inscrição já está isenta.", pendente: "Esta contribuição já está pendente." }[destino];
  }
  return null;
}

/** O participante só avisa a contribuição de inscrição ativa que ainda não foi confirmada nem isentada. */
export function participantePodeInformar(atual: { situacao: SituacaoInscricao; pagamento: SituacaoPagamento; comprovante_file_id?: string | null }): string | null {
  if (atual.situacao === "cancelada") return "Esta inscrição foi cancelada.";
  if (atual.situacao !== "confirmada") return "Sua vaga ainda não foi confirmada. A contribuição será liberada quando houver uma vaga.";
  if (atual.comprovante_file_id) return "Já existe um comprovante anexado a esta inscrição.";
  if (atual.pagamento === "pago") return "Esta contribuição já foi confirmada.";
  if (atual.pagamento === "informado") return "Esta contribuição já foi informada. Você pode anexar o comprovante pela sua conta.";
  if (atual.pagamento === "isento") return "Esta inscrição está isenta de contribuição.";
  if (atual.pagamento === "credito") return "Esta participação já está paga com crédito.";
  if (atual.pagamento === "aniversario") return "Esta participação está confirmada com o bônus de aniversário.";
  return null;
}

/** Anexar depois só é permitido se a participação estiver confirmada e ainda não houver comprovante. */
export function participantePodeAnexarComprovante(atual: {
  situacao: SituacaoInscricao;
  pagamento: SituacaoPagamento;
  comprovante_file_id?: string | null;
}): string | null {
  if (atual.situacao === "cancelada") return "Esta inscrição foi cancelada.";
  if (atual.situacao !== "confirmada") return "Sua vaga ainda não foi confirmada. A contribuição será liberada quando houver uma vaga.";
  if (atual.comprovante_file_id) return "Já existe um comprovante anexado a esta inscrição.";
  if (atual.pagamento === "pago") return "Esta contribuição já foi confirmada.";
  if (atual.pagamento === "isento") return "Esta inscrição está isenta de contribuição.";
  if (atual.pagamento === "credito") return "Esta participação já está paga com crédito.";
  if (atual.pagamento === "aniversario") return "Esta participação está confirmada com o bônus de aniversário.";
  if (atual.pagamento !== "pendente" && atual.pagamento !== "informado" && atual.pagamento !== "na_hora") {
    return "Não é possível anexar comprovante nesta situação.";
  }
  return null;
}

/**
 * Valor em reais vindo de formulário: vazio vira null; aceita "150", "150.5" e "150,50".
 * Devolve erro para negativo, zero, não numérico ou acima do teto. Arredonda para centavos.
 */
export function lerValor(bruto: unknown): { valor: number | null } | { erro: string } {
  if (bruto === null || bruto === undefined) return { valor: null };
  if (typeof bruto === "number") return validar(bruto);
  const texto = String(bruto).trim().replace(/\s/g, "").replace(/^R\$/i, "");
  if (!texto) return { valor: null };
  // "1.234,56" → "1234.56"; "150,5" → "150.5"
  const normal = texto.includes(",") ? texto.replace(/\./g, "").replace(",", ".") : texto;
  if (!/^\d+(\.\d{1,2})?$/.test(normal)) return { erro: "Informe o valor em reais, por exemplo 150,00." };
  return validar(Number(normal));
}

function validar(n: number): { valor: number } | { erro: string } {
  if (!Number.isFinite(n) || n <= 0) return { erro: "O valor precisa ser maior que zero." };
  if (n > VALOR_MAXIMO) return { erro: `O valor não pode passar de R$ ${VALOR_MAXIMO.toLocaleString("pt-BR")}. Confira os números.` };
  return { valor: Math.round(n * 100) / 100 };
}

/** Valor da contribuição de um ritual: o próprio do evento (0 = entrada franca) ou, sem ele, o padrão das Configurações. */
export function valorDoEvento(evento: { valor_contribuicao?: number | null } | null | undefined, padrao: number | null | undefined): number | null {
  const proprio = evento?.valor_contribuicao;
  if (typeof proprio === "number" && Number.isFinite(proprio) && proprio >= 0) return proprio;
  return typeof padrao === "number" ? padrao : null;
}

/** Entrada franca: o ritual tem valor próprio zerado e não pede contribuição. */
export function entradaFranca(evento: { valor_contribuicao?: number | null } | null | undefined): boolean {
  return evento?.valor_contribuicao === 0;
}
