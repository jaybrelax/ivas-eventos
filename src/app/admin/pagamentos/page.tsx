import Link from "next/link";
import { ChevronLeft, ChevronRight, Clock, FileImage, HandCoins, Heart, Ticket, Wallet } from "lucide-react";
import { exigir } from "@/lib/auth";
import { PODE } from "@/lib/config";
import { dataCurta, hoje } from "@/lib/format";
import { pagamentosDoAno, type ItemPagamento } from "@/lib/pagamentos";
import { pacotesComResumo } from "@/lib/creditos";
import { ROTULO_PACOTE } from "@/lib/creditos-rotulos";
import { mapaUsuarios } from "@/lib/usuarios";
import type { SituacaoPagamento } from "@/lib/types";
import { Titulo } from "@/components/Titulo";
import { Avatar } from "@/components/Avatar";
import { FiltrosPagamentos, MesPagamentos } from "./FiltrosPagamentos";
import { ExportarCsv } from "./ExportarCsv";
import { LinhaPagamento, type DadosPagamento } from "./LinhaPagamento";
import { IconeStatusContribuicao } from "@/components/IconeStatusContribuicao";

const formatoReal = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const tituloRitual = (i: Pick<ItemPagamento, "titulo" | "ritualNumero">) => i.ritualNumero ? `Ritual N° ${i.ritualNumero} | ${i.titulo}` : i.titulo;

const PAGAMENTO: Record<SituacaoPagamento, { rotulo: string; cor: string }> = {
  pendente: { rotulo: "Pendente", cor: "bg-stone-100 text-stone-600" },
  informado: { rotulo: "Informado", cor: "bg-amber-50 text-amber-700" },
  pago: { rotulo: "Contribuído", cor: "bg-emerald-50 text-emerald-700" },
  isento: { rotulo: "Isento", cor: "bg-violet-100 text-violet-800" },
  na_hora: { rotulo: "Na hora", cor: "bg-ouro-100 text-ouro-700" },
  credito: { rotulo: "Crédito de pacote", cor: "bg-violet-50 text-violet-700" },
  aniversario: { rotulo: "Bônus de aniversário", cor: "bg-fuchsia-50 text-fuchsia-800" },
};

const dataHora = (iso: string) =>
  new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" })
    .format(new Date(iso)).replace(",", " às");

const SITUACAO_INSCRICAO: Record<ItemPagamento["situacao"], string> = { confirmada: "Confirmada", espera: "Lista de espera", cancelada: "Cancelada" };

/** O que o modal do pagamento mostra, já formatado. */
function dadosModal(i: ItemPagamento): DadosPagamento {
  return {
    usuarioId: i.usuarioId, nome: i.nome, foto: i.foto, eventoId: i.eventoId, evento: tituloRitual(i), dataEvento: dataCurta(i.data), tipoNome: i.tipoNome,
    situacaoInscricao: SITUACAO_INSCRICAO[i.situacao] ?? i.situacao,
    pagamento: i.pagamento, pagamentoRotulo: PAGAMENTO[i.pagamento].rotulo, pagamentoCor: PAGAMENTO[i.pagamento].cor,
    valor: i.valor != null ? formatoReal(i.valor) : null,
    informadoEm: i.informadoEm ? dataHora(i.informadoEm) : null, pagoEm: i.pagoEm ? dataHora(i.pagoEm) : null,
    comprovante: i.comprovante, origemCredito: i.origemCredito,
  };
}

export default async function Financeiro({ searchParams }: PageProps<"/admin/pagamentos">) {
  await exigir(PODE.editarEventos);
  const sp = await searchParams;
  const hj = hoje();
  const anoAtual = Number(hj.slice(0, 4));
  const ano = Number(sp.ano) || anoAtual;
  const mes = sp.mes ? Number(sp.mes) : null;
  const eventoFiltro = typeof sp.evento === "string" ? sp.evento : "";
  const pagamentoFiltro = typeof sp.pagamento === "string" ? sp.pagamento : "";
  const linkAno = (proximoAno: number) => {
    const p = new URLSearchParams({ ano: String(proximoAno) });
    if (mes) p.set("mes", String(mes));
    if (pagamentoFiltro) p.set("pagamento", pagamentoFiltro);
    return `/admin/pagamentos?${p}`;
  };

  const todos = await pagamentosDoAno(ano);
  const itens = todos.filter(
    (i) =>
      (!mes || Number(i.data.slice(5, 7)) === mes) &&
      (!eventoFiltro || i.eventoId === eventoFiltro) &&
      (!pagamentoFiltro || i.pagamento === pagamentoFiltro),
  );

  const eventosUnicos = [...new Map(todos.map((i) => [i.eventoId, tituloRitual(i)])).entries()]
    .map(([id, titulo]) => ({ id, titulo }))
    .sort((a, b) => a.titulo.localeCompare(b.titulo));

  // Compras de pacotes de créditos do ano (pagas, informadas ou pendentes), pela data do pagamento ou do lançamento
  const usuarios = await mapaUsuarios();
  const dataDoPacote = (p: { pago_em: string | null; informado_em: string | null; $createdAt: string }) =>
    new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Sao_Paulo" }).format(new Date(p.pago_em ?? p.informado_em ?? p.$createdAt));
  const mostrarPacotes = !eventoFiltro && (!pagamentoFiltro || ["pago", "informado", "pendente"].includes(pagamentoFiltro));
  const pacotes = (await pacotesComResumo())
    .filter((p) => p.situacao !== "cancelado")
    .map((p) => ({ ...p, data: dataDoPacote(p) }))
    .filter((p) => Number(p.data.slice(0, 4)) === ano && (!mes || Number(p.data.slice(5, 7)) === mes) && (!pagamentoFiltro || p.situacao === pagamentoFiltro))
    .sort((a, b) => b.data.localeCompare(a.data));
  const pacotesVisiveis = mostrarPacotes ? pacotes : [];
  const valorPacotes = (sit: string) => pacotesVisiveis.filter((p) => p.situacao === sit).reduce((s, p) => s + (p.valor ?? 0), 0);

  const totalPago = itens.filter((i) => i.pagamento === "pago").reduce((s, i) => s + (i.valor ?? 0), 0) + valorPacotes("pago");
  const totalInformado = itens.filter((i) => i.pagamento === "informado").length + pacotesVisiveis.filter((p) => p.situacao === "informado").length;
  const totalPendente = itens.filter((i) => i.pagamento === "pendente").length + pacotesVisiveis.filter((p) => p.situacao === "pendente").length;
  const totalIsento = itens.filter((i) => i.pagamento === "isento").length;

  const kpis = [
    { rotulo: "Recebido", valor: formatoReal(totalPago), Icone: Wallet, cor: "bg-emerald-50 text-emerald-600" },
    { rotulo: "Aguardando confirmação", valor: totalInformado, Icone: Clock, cor: "bg-amber-50 text-amber-600" },
    { rotulo: "Pendentes", valor: totalPendente, Icone: HandCoins, cor: "bg-stone-100 text-stone-600" },
    { rotulo: "Isentos", valor: totalIsento, Icone: Heart, cor: "bg-violet-100 text-violet-700" },
  ];

  return (
    <>
      <Titulo
        sobre="Relatório"
        titulo={`Financeiro de ${ano}`}
        subtitulo="Contribuições nos rituais e compras de pacotes de créditos, por situação."
        acoes={
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 rounded-xl border border-stone-200 bg-white p-1 shadow-sm">
              <Link href={linkAno(ano - 1)} className="btn-fantasma h-8 px-2.5" aria-label={`Ano ${ano - 1}`}><ChevronLeft size={16} />{ano - 1}</Link>
              <span className="px-2 text-sm font-semibold tabular-nums">{ano}</span>
              {ano < anoAtual + 1 ? (
                <Link href={linkAno(ano + 1)} className="btn-fantasma h-8 px-2.5" aria-label={`Ano ${ano + 1}`}>{ano + 1}<ChevronRight size={16} /></Link>
              ) : <span className="w-16" />}
            </div>
            <MesPagamentos />
          </div>
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-3 xl:grid-cols-4">
        {kpis.map(({ rotulo, valor, Icone, cor }) => (
          <div key={rotulo} className="cartao flex flex-col items-start gap-3 p-4 sm:flex-row sm:items-center sm:gap-4 sm:p-5">
            <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${cor}`}><Icone size={20} /></span>
            <div className="min-w-0">
              <p className="truncate text-[13px] text-stone-500">{rotulo}</p>
              <p className="text-2xl font-semibold tracking-tight text-stone-900 tabular-nums">{valor}</p>
            </div>
          </div>
        ))}
      </div>

      <section className="cartao overflow-hidden p-0 sm:p-0">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 px-5 py-4 sm:px-6">
          <FiltrosPagamentos eventos={eventosUnicos} />
          <ExportarCsv itens={itens} nomeArquivo={`pagamentos-${ano}.csv`} />
        </div>

        {/* Celular e tablet: um cartão por pagamento (sem rolagem lateral) */}
        <ul className="divide-y divide-stone-100 lg:hidden">
          {itens.length ? itens.map((i) => (
            <LinhaPagamento key={i.inscricaoId} as="li" className="space-y-2 px-4 py-3.5 transition active:bg-stone-50" dados={dadosModal(i)}>
              <div className="flex items-start justify-between gap-3">
                <Link href={`/admin/participantes/${i.usuarioId}`} className="flex min-w-0 items-center gap-2.5 py-1 hover:underline">
                  <Avatar nome={i.nome} foto={i.foto} tamanho={32} className="ring-0" />
                  <span className="min-w-0 truncate text-sm font-medium text-stone-800">{i.nome}</span>
                </Link>
                <span className="flex shrink-0 flex-col items-end gap-1.5 text-right">
                  <span className={`chip gap-1 whitespace-nowrap ${i.pagamento === "isento" ? "tag-isento" : ""} ${PAGAMENTO[i.pagamento].cor}`}><IconeStatusContribuicao situacao={i.pagamento} />{PAGAMENTO[i.pagamento].rotulo}</span>
                  <span className="text-base font-semibold leading-none text-stone-900 tabular-nums">{i.valor != null ? formatoReal(i.valor) : <span className="text-stone-300">—</span>}</span>
                </span>
              </div>
              <p className="text-sm text-stone-600">
                <Link href={`/admin/eventos/${i.eventoId}`} className="hover:text-mata-700 hover:underline">{tituloRitual(i)}</Link>
                <span className="text-stone-400"> · {dataCurta(i.data)}</span>
              </p>
              {i.comprovante && (
                <div className="flex justify-end">
                  <a href={`/api/comprovante/${i.comprovante}`} target="_blank" rel="noopener noreferrer" aria-label={`Abrir o comprovante de ${i.nome}`} className="inline-flex h-11 items-center gap-1.5 rounded-lg px-2 text-xs font-medium text-mata-700 hover:bg-mata-50">
                    <FileImage size={15} aria-hidden /> Comprovante
                  </a>
                </div>
              )}
            </LinhaPagamento>
          )) : (
            <li className="px-4 py-10 text-center text-sm text-stone-400">Nenhum pagamento encontrado para este filtro.</li>
          )}
        </ul>

        {/* Desktop (a partir de 1024 px): tabela de colunas fixas, sem rolagem lateral */}
        <div className="hidden lg:block">
          <table className="w-full table-fixed text-sm">
            <colgroup>
              <col className="w-[26%]" />
              <col />
              <col className="w-28" />
              <col className="w-28" />
              <col className="w-48" />
            </colgroup>
            <thead className="border-b border-stone-100 bg-stone-50/80 text-left text-xs text-stone-500">
              <tr>
                <th className="px-5 py-3.5 font-medium">Pessoa</th>
                <th className="px-3 py-3.5 font-medium">Evento</th>
                <th className="px-3 py-3.5 font-medium whitespace-nowrap">Data</th>
                <th className="px-3 py-3.5 text-right font-medium">Valor</th>
                <th className="px-3 py-3.5 font-medium">Situação</th>
              </tr>
            </thead>
            <tbody>
              {itens.length ? itens.map((i) => (
                <LinhaPagamento key={i.inscricaoId} as="tr" className="border-b border-stone-100 align-middle transition last:border-0 hover:bg-stone-50/70 focus-visible:bg-stone-50" dados={dadosModal(i)}>
                  <td className="px-5 py-3">
                    <Link href={`/admin/participantes/${i.usuarioId}`} title={`Ver o perfil de ${i.nome}`} className="flex min-w-0 items-center gap-2.5 hover:underline">
                      <Avatar nome={i.nome} foto={i.foto} tamanho={32} className="ring-0" />
                      <span className="min-w-0 truncate font-medium text-stone-800">{i.nome}</span>
                    </Link>
                  </td>
                  <td className="px-3 py-3 text-stone-600">
                    <Link href={`/admin/eventos/${i.eventoId}`} title={tituloRitual(i)} className="line-clamp-2 leading-snug hover:text-mata-700 hover:underline">{tituloRitual(i)}</Link>
                  </td>
                  <td className="px-3 py-3 whitespace-nowrap text-stone-500 tabular-nums">{dataCurta(i.data)}</td>
                  <td className="px-3 py-3 text-right whitespace-nowrap tabular-nums">{i.valor != null ? formatoReal(i.valor) : <span className="text-stone-300">—</span>}</td>
                  <td className="px-3 py-3">
                    <div className="flex items-center gap-1.5">
                      <span className={`chip gap-1 whitespace-nowrap ${i.pagamento === "isento" ? "tag-isento" : ""} ${PAGAMENTO[i.pagamento].cor}`}><IconeStatusContribuicao situacao={i.pagamento} />{PAGAMENTO[i.pagamento].rotulo}</span>
                      {i.comprovante && (
                        <a href={`/api/comprovante/${i.comprovante}`} target="_blank" rel="noopener noreferrer" title="Abrir o comprovante" aria-label={`Abrir o comprovante de ${i.nome}`} className="inline-grid h-8 w-8 shrink-0 place-items-center rounded-lg text-mata-700 transition hover:bg-mata-50">
                          <FileImage size={16} aria-hidden />
                        </a>
                      )}
                    </div>
                  </td>
                </LinhaPagamento>
              )) : (
                <tr>
                  <td colSpan={5} className="px-5 py-10 text-center text-sm text-stone-400">Nenhum pagamento encontrado para este filtro.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {pacotesVisiveis.length > 0 && (
        <section className="cartao mt-6 overflow-hidden p-0 sm:p-0">
          <div className="flex items-center justify-between gap-3 border-b border-stone-100 px-5 py-4 sm:px-6">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-stone-800"><Ticket size={16} className="text-violet-600" aria-hidden /> Compras de pacotes de créditos</h2>
            <span className="text-xs text-stone-500 tabular-nums">{pacotesVisiveis.length} {pacotesVisiveis.length === 1 ? "pacote" : "pacotes"}</span>
          </div>
          <ul className="divide-y divide-stone-100">
            {pacotesVisiveis.map((p) => {
              const u = usuarios.get(p.usuario_id);
              const nome = u?.nome ?? "Participante";
              const [a, m, d] = p.data.split("-");
              return (
                <li key={p.$id} className="flex items-center gap-3 px-4 py-3 sm:px-6">
                  <Link href={`/admin/participantes/${p.usuario_id}`} className="flex min-w-0 flex-1 items-center gap-2.5 hover:underline">
                    <Avatar nome={nome} foto={u?.foto ?? null} tamanho={32} className="ring-0" />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium text-stone-800">{nome}</span>
                      <span className="block truncate text-xs text-stone-500">{p.nome ?? "Pacote"} · {p.quantidade} {p.quantidade === 1 ? "crédito" : "créditos"} · {d}/{m}/{a}</span>
                    </span>
                  </Link>
                  <span className="flex shrink-0 flex-col items-end gap-1">
                    <span className={`chip whitespace-nowrap ${ROTULO_PACOTE[p.situacao].cor}`}>{ROTULO_PACOTE[p.situacao].rotulo}</span>
                    <span className="text-sm font-semibold text-stone-900 tabular-nums">{p.valor != null ? formatoReal(p.valor) : <span className="text-stone-300">—</span>}</span>
                  </span>
                  {p.comprovante_file_id && (
                    <a href={`/api/comprovante/${p.comprovante_file_id}`} target="_blank" rel="noopener noreferrer" title="Abrir o comprovante" aria-label={`Abrir o comprovante de ${nome}`} className="inline-grid h-9 w-9 shrink-0 place-items-center rounded-lg text-mata-700 transition hover:bg-mata-50">
                      <FileImage size={16} aria-hidden />
                    </a>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </>
  );
}
