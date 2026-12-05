import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, GlassWater, MessageSquareText, Receipt, Ticket } from "lucide-react";
import { exigirSessao } from "@/lib/auth";
import { getDadosInstituto, getEvento, listarTipos } from "@/lib/data";
import { lerDoses, totalDoses } from "@/lib/doses";
import { Copo } from "@/components/CopoDose";
import { avaliacaoDaInscricao, depoimentosDaInscricao, inscricaoDoDono, podeDepor } from "@/lib/depoimentos";
import { ASPECTOS, formatarNota } from "@/lib/depoimentos-regras";
import { dataCurta } from "@/lib/format";
import { CabecalhoPublico } from "@/components/publico/CabecalhoPublico";
import { FormularioDepoimento } from "./FormularioDepoimento";
import { EditarAvaliacao, EditarDepoimento } from "./EditarConteudo";
import { AnexarComprovante } from "./AnexarComprovante";
import { BotaoComprovante } from "../../BotaoComprovante";
import { IconeStatusContribuicao } from "@/components/IconeStatusContribuicao";
import { detalheDaContribuicao, type StatusContribuicao } from "@/lib/contribuicao-participacao";

const STATUS: Record<StatusContribuicao, { rotulo: string; cor: string }> = {
  pendente: { rotulo: "Pendente", cor: "bg-amber-50 text-amber-700" },
  verificar: { rotulo: "A verificar", cor: "bg-sky-50 text-sky-700" },
  confirmado: { rotulo: "Confirmado", cor: "bg-emerald-50 text-emerald-700" },
  isento: { rotulo: "Isento", cor: "bg-violet-100 text-violet-800" },
  bonus: { rotulo: "Bônus", cor: "bg-fuchsia-50 text-fuchsia-800" },
};

export default async function ParticipacaoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const usuario = await exigirSessao(`/minha-conta/participacao/${id}`);
  const inscricao = await inscricaoDoDono(id, usuario.id);
  if (!inscricao || inscricao.situacao !== "confirmada") notFound();
  const [evento, dados, avaliacao, depoimentos, permitido] = await Promise.all([
    getEvento(inscricao.evento_id), getDadosInstituto(), avaliacaoDaInscricao(id), depoimentosDaInscricao(id), podeDepor(inscricao),
  ]);
  if (!evento) notFound();
  const tipoEvento = (await listarTipos()).find((tipo) => tipo.$id === evento.tipo_id);
  const endereco = dados.enderecos.find((e) => e.$id === evento.endereco_id);
  const doses = lerDoses(inscricao.doses).filter((d) => d.ml > 0);
  const detalhe = await detalheDaContribuicao(inscricao, usuario.id);
  // O card some quando a participação já tem avaliação e depoimento (um de cada). Sem depoimento, fica no topo; com depoimento (e sem avaliação), acima de "Meus depoimentos"
  const formulario = permitido && (!avaliacao || depoimentos.length === 0) ? <FormularioDepoimento inscricaoId={id} jaAvaliou={!!avaliacao} jaDepoimentou={depoimentos.length > 0} capa={evento.capa_file_id} /> : null;
  const formularioNoTopo = depoimentos.length === 0;
  return <div className="min-h-screen bg-fundo text-stone-900">
    <CabecalhoPublico instituto={dados.instituto} />
    <main className="mx-auto max-w-3xl space-y-5 px-4 py-7 pb-20 sm:px-6">
      <Link href="/minha-conta?aba=proximos#historico" className="inline-flex items-center gap-2 text-sm font-semibold text-mata-700"><ArrowLeft size={16} /> Participações</Link>
      <header><p className="text-xs font-bold uppercase tracking-wider text-ouro-700">Minha participação{evento.ritual_numero_geral ? ` · Ritual Nº ${evento.ritual_numero_geral}` : ""}</p><h1 className="mt-1 font-display text-2xl font-semibold">{evento.titulo}</h1><p className="mt-2 text-sm text-stone-600">{dataCurta(evento.data)} às {evento.hora_inicio}{endereco ? ` · ${endereco.apelido}` : evento.endereco_livre ? ` · ${evento.endereco_livre}` : ""}</p></header>
      {formularioNoTopo && formulario}
      {!permitido && <p className="text-sm text-stone-500">Você poderá deixar seu depoimento a partir do dia seguinte ao ritual.</p>}
      <div className="grid gap-5 sm:grid-cols-2 sm:gap-3">
        <section className="cartao"><h2 className="flex items-center gap-2 font-semibold"><GlassWater size={18} /> Doses registradas</h2>{doses.length ? <div className="doses-participacao"><ul className={`mt-3 grid gap-2.5 ${doses.length > 2 ? "grid-cols-3" : "grid-cols-2"}`}>{doses.map((d) => <li key={d.n} className="modal-dose-item flex items-center gap-3 rounded-xl border border-amber-900/10 bg-white p-2.5" aria-label={`${d.n}ª dose: ${d.ml} ml`}><Copo ml={d.ml} pequeno /><span className="min-w-0"><span className="block text-[11px] font-semibold tracking-wide text-stone-500 uppercase">{d.n}ª dose</span><span className="block text-lg leading-tight font-bold text-amber-950 tabular-nums">{d.ml} ml</span></span></li>)}</ul><p className="mt-3 text-sm font-semibold">Total de {totalDoses(doses)} ml</p></div> : <p className="mt-3 text-sm text-stone-500">Nenhuma dose registrada.</p>}</section>
        <section className="cartao">
          <div className="flex items-start justify-between gap-3">
            <h2 className="flex items-center gap-2 font-semibold"><Receipt size={18} /> Minha contribuição</h2>
            <span className={`chip shrink-0 gap-1 ${STATUS[detalhe.status].cor}`}>{detalhe.status === "pendente" && <IconeStatusContribuicao situacao="pendente" />}{STATUS[detalhe.status].rotulo}</span>
          </div>
          <p className="mt-3 flex items-center gap-1.5 text-sm font-semibold">{detalhe.credito && <Ticket size={15} className="shrink-0 text-stone-400" aria-hidden />}{detalhe.titulo}{detalhe.forma && ` · ${detalhe.forma}`}</p>
          {detalhe.valor != null && !detalhe.credito && <p className="mt-1 text-sm text-stone-600">{detalhe.valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</p>}
          {detalhe.credito && <dl className="mt-1.5 space-y-0.5 text-sm text-stone-600">
            <div><dt className="sr-only">Crédito</dt><dd>Crédito {detalhe.credito.rotulo} · {detalhe.credito.origemCredito}</dd></div>
            <div><dt className="sr-only">Pacote</dt><dd>{detalhe.credito.pacoteNome} ({detalhe.credito.pacoteQuantidade} {detalhe.credito.pacoteQuantidade === 1 ? "crédito" : "créditos"})</dd><dd>{detalhe.credito.pacoteOrigem} em {detalhe.credito.pacoteData}</dd></div>
          </dl>}
          {detalhe.comprovanteId && <p className="mt-3 text-sm"><BotaoComprovante id={detalhe.comprovanteId} /></p>}
          {tipoEvento?.conta_como_ritual && <AnexarComprovante eventoId={evento.$id} inscricaoId={id} pagamento={inscricao.pagamento} temComprovante={!!inscricao.comprovante_file_id} />}
        </section>
      </div>
      {avaliacao && <section className="cartao"><h2 className="font-semibold">Sua avaliação</h2><dl className="mt-3 space-y-2">{ASPECTOS.map(([chave, rotulo]) => <div key={chave} className="flex justify-between gap-3 text-sm"><dt>{rotulo}</dt><dd className="font-bold tabular-nums text-mata-800">{formatarNota(avaliacao[chave])}</dd></div>)}</dl>{permitido && <EditarAvaliacao inscricaoId={id} inicial={Object.fromEntries(ASPECTOS.map(([chave]) => [chave, avaliacao[chave]])) as import("@/lib/depoimentos-regras").Notas} />}</section>}
      {!formularioNoTopo && formulario}
      <section className="cartao"><h2 className="flex items-center gap-2 font-semibold"><MessageSquareText size={18} /> Meus depoimentos</h2>{depoimentos.length ? <ul className="mt-3 space-y-3">{depoimentos.map((d) => <EditarDepoimento key={d.$id} inscricaoId={id} item={{ id: d.$id, texto: d.texto, criadoEm: d.$createdAt }} />)}</ul> : <p className="mt-3 text-sm text-stone-500">Você ainda não escreveu um depoimento.</p>}</section>
    </main>
  </div>;
}
