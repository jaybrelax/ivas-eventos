import "server-only";
import { Query } from "node-appwrite";
import { TABLES } from "./config";
import { listar, listarEventos, listarTipos } from "./data";
import { inscricoesDosEventos } from "./inscricoes";
import { mapaUsuarios } from "./usuarios";
import type { Credito, Pacote, SituacaoInscricao, SituacaoPagamento } from "./types";

export type ItemPagamento = {
  inscricaoId: string;
  usuarioId: string;
  nome: string;
  foto: string | null;
  eventoId: string;
  titulo: string;
  ritualNumero: number | null;
  data: string;
  tipoId: string;
  tipoNome: string;
  tipoCor: string;
  situacao: SituacaoInscricao;
  pagamento: SituacaoPagamento;
  valor: number | null;
  pagoEm: string | null;
  informadoEm: string | null;
  comprovante: string | null;
  /** Pagamento com crédito: de onde veio (pacote, quem comprou ou lançou, e quem cedeu). */
  origemCredito: string | null;
};

/** Lê em lotes as linhas de uma tabela pelos ids (o Appwrite limita o tamanho de Query.equal). */
async function porIds<T>(tabela: string, ids: string[]): Promise<T[]> {
  const saida: T[] = [];
  for (let i = 0; i < ids.length; i += 100) saida.push(...(await listar<T>(tabela, [Query.equal("$id", ids.slice(i, i + 100)), Query.limit(100)])));
  return saida;
}

/** Inscrições com contribuição (eventos que contam como ritual) de um ano, já com pessoa e evento — para o relatório de pagamentos. */
export async function pagamentosDoAno(ano: number): Promise<ItemPagamento[]> {
  const [eventos, tipos, usuarios] = await Promise.all([
    listarEventos({ inicio: `${ano}-01-01`, fim: `${ano}-12-31` }),
    listarTipos(),
    mapaUsuarios(),
  ]);
  const tipoPorId = new Map(tipos.map((t) => [t.$id, t]));
  const eventosComContribuicao = eventos.filter((e) => tipoPorId.get(e.tipo_id)?.conta_como_ritual);
  if (!eventosComContribuicao.length) return [];

  const eventoPorId = new Map(eventosComContribuicao.map((e) => [e.$id, e]));
  const inscricoes = await inscricoesDosEventos(eventosComContribuicao.map((e) => e.$id));

  // Origem dos créditos usados: crédito → pacote → quem comprou, quem lançou e quem cedeu
  const idsCredito = [...new Set(inscricoes.filter((i) => i.pagamento === "credito" && i.credito_id).map((i) => i.credito_id as string))];
  const creditoPorId = new Map((idsCredito.length ? await porIds<Credito>(TABLES.creditos, idsCredito) : []).map((c) => [c.$id, c]));
  const idsPacote = [...new Set([...creditoPorId.values()].map((c) => c.pacote_id))];
  const pacotePorId = new Map((idsPacote.length ? await porIds<Pacote>(TABLES.pacotes, idsPacote) : []).map((p) => [p.$id, p]));
  const origemDe = (creditoId: string | null | undefined): string | null => {
    const c = creditoId ? creditoPorId.get(creditoId) : undefined;
    if (!c) return null;
    const p = pacotePorId.get(c.pacote_id);
    const nomeDe = (id: string | null | undefined) => (id ? usuarios.get(id)?.nome ?? "usuário removido" : null);
    const partes = [
      p ? `Pacote ${p.nome ?? "sem nome"} (${p.quantidade} ${p.quantidade === 1 ? "crédito" : "créditos"}), crédito ${c.numero}/${p.quantidade}` : `Crédito ${c.numero}`,
      p ? (p.origem === "equipe" ? "lançado pela equipe" : `comprado por ${nomeDe(c.comprador_id) ?? "—"}`) : null,
      c.cedido_de ? `cedido por ${nomeDe(c.cedido_de)}` : null,
    ];
    return partes.filter(Boolean).join(" · ");
  };

  return inscricoes
    // O bônus é um benefício de participação, nunca um item financeiro.
    .filter((i) => i.pagamento !== "aniversario")
    .flatMap((i) => {
      const e = eventoPorId.get(i.evento_id);
      if (!e) return [];
      const tipo = tipoPorId.get(e.tipo_id);
      const u = usuarios.get(i.usuario_id);
      return [{
        inscricaoId: i.$id,
        usuarioId: i.usuario_id,
        nome: u?.nome ?? "Usuário removido",
        foto: u?.foto ?? null,
        eventoId: e.$id,
        titulo: e.titulo,
        ritualNumero: e.ritual_numero_geral ?? null,
        data: e.data,
        tipoId: e.tipo_id,
        tipoNome: tipo?.nome ?? "",
        tipoCor: tipo?.cor ?? "#999",
        situacao: i.situacao,
        pagamento: i.pagamento,
        valor: i.valor,
        pagoEm: i.pago_em,
        informadoEm: i.informado_em,
        comprovante: i.comprovante_file_id,
        origemCredito: i.pagamento === "credito" ? origemDe(i.credito_id) : null,
      }];
    })
    .sort((a, b) => b.data.localeCompare(a.data) || a.nome.localeCompare(b.nome));
}
