import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight, ClipboardList, Gift, History, Package, Receipt, Ticket } from "lucide-react";
import { Star } from "lucide-react";
import { exigirSessao } from "@/lib/auth";
import { urlImagem } from "@/lib/links";
import { creditosESaldo, destinatariosRecentesCessao, historicoCreditos, pacotesComResumo, listarPlanos, rotulosDosCreditos, saldoDoUsuario, type CreditoItem } from "@/lib/creditos";
import { resumoBonusAniversario } from "@/lib/bonus-aniversario";
import { inscricoesAvaliadas } from "@/lib/depoimentos";
import { pacoteInativo, ROTULO_ACAO, ROTULO_CREDITO, ROTULO_PACOTE, ROTULO_PACOTE_INATIVO } from "@/lib/creditos-rotulos";
import { getDadosInstituto, getInstituto, listarEventos } from "@/lib/data";
import { lerPreferenciasCreditos } from "@/lib/creditos-preferencias";
import { limiteCessao } from "@/lib/creditos-regras";
import { mapaUsuarios } from "@/lib/usuarios";
import { dataCurta, dataPorExtenso, formatarIdRitual } from "@/lib/format";
import { inscricoesComEventos, type ItemInscricao } from "@/lib/inscricoes";
import { participacoesNaEquipe } from "@/lib/guarnicao";
import { Avatar } from "@/components/Avatar";
import { CabecalhoPublico } from "@/components/publico/CabecalhoPublico";
import { RodapePublico } from "@/components/publico/RodapePublico";
import { ProximoRitualCard } from "@/components/publico/ProximoRitualCard";
import { CancelarParticipacao } from "@/components/publico/CancelarParticipacao";
import { BotaoComprovante } from "./BotaoComprovante";
import { CederCreditos, ComprarPacote, QuitarDebito, QuitarTodosDebitos, type PacoteCedivel } from "./CreditosCliente";
import { AbasMinhaConta, type AbaMinhaConta } from "./AbasMinhaConta";
import { IconeStatusContribuicao } from "@/components/IconeStatusContribuicao";

export const metadata: Metadata = { title: "Minha conta" };

const PAGAMENTO: Record<ItemInscricao["pagamento"], { rotulo: string; cor: string }> = {
  pendente: { rotulo: "Pagamento pendente", cor: "bg-amber-50 text-amber-700" },
  informado: { rotulo: "Pagamento informado", cor: "bg-amber-50 text-amber-700" },
  pago: { rotulo: "Contribuiu", cor: "bg-emerald-50 text-emerald-700" },
  isento: { rotulo: "Isento", cor: "bg-violet-100 text-violet-800" },
  na_hora: { rotulo: "Na hora", cor: "bg-ouro-100 text-ouro-700" },
  credito: { rotulo: "Crédito", cor: "bg-violet-50 text-violet-700" },
  aniversario: { rotulo: "Bônus de aniversário", cor: "bg-fuchsia-50 text-fuchsia-800" },
};

const SITUACAO: Record<ItemInscricao["situacao"], { rotulo: string; cor: string }> = {
  confirmada: { rotulo: "Inscrição confirmada", cor: "bg-mata-100 text-mata-800" },
  espera: { rotulo: "Lista de espera", cor: "bg-amber-50 text-amber-700" },
  cancelada: { rotulo: "Cancelado", cor: "bg-stone-100 text-stone-500" },
};

const formatoReal = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/** Dados que o cadastro de participante pede; o que faltar aparece no aviso "Complete seu cadastro". */
function dadosFaltando(u: Awaited<ReturnType<typeof exigirSessao>>): string[] {
  const falta: string[] = [];
  if (!u.telefone) falta.push("WhatsApp");
  if (!u.dataNascimento) falta.push("data de nascimento");
  if (!u.cpf) falta.push("CPF");
  if (!u.estado || !u.cidade) falta.push("estado e cidade");
  if (!u.sexo) falta.push("gênero");
  return falta;
}

export default async function MinhaContaPage({ searchParams }: PageProps<"/minha-conta">) {
  const u = await exigirSessao("/minha-conta");
  const sp = await searchParams;
  const abaBruta = String(sp?.aba ?? "proximos");
  const aba: AbaMinhaConta = abaBruta === "creditos" ? abaBruta : "proximos";

  const [{ instituto, enderecos, telefones, redes, pix }, itens, conta, bonusAniversario] = await Promise.all([
    getDadosInstituto(),
    inscricoesComEventos(u.id),
    // Saldo aparece na aba Créditos e como aviso quando está negativo; se o banco dos créditos ainda não existe, a conta segue funcionando.
    // Na aba Créditos, saldo e lista saem de uma leitura só dos créditos da pessoa.
    aba === "creditos" ? creditosESaldo(u.id).catch(() => null)
      : aba === "proximos" ? saldoDoUsuario(u.id).then((saldo) => ({ saldo, creditos: [] })).catch(() => null)
      : Promise.resolve(null),
    aba === "proximos" ? resumoBonusAniversario(u).catch(() => null) : Promise.resolve(null),
  ]);
  const saldo = conta?.saldo ?? null;
  // Só para participantes: a equipe tem outro cadastro
  const faltando = u.tipo === "participante" ? dadosFaltando(u) : [];

  const proximos = itens.filter((i) => !i.passado && i.situacao !== "cancelada")
    .sort((a, b) => `${a.data}T${a.hora}`.localeCompare(`${b.data}T${b.hora}`));
  // Eventos em que atuou como mestre ou guardião, mesmo sem inscrição própria, entram no histórico
  const naEquipe: ItemInscricao[] = aba === "proximos"
    ? (await participacoesNaEquipe(u.id, new Set(itens.map((i) => i.eventoId))).catch(() => [])).filter((p) => p.passado).map((p) => ({
        inscricaoId: p.candidaturaId, eventoId: p.eventoId, titulo: p.titulo, capa: p.capa, data: p.data, hora: p.hora, ritualNumero: p.ritualNumero,
        situacao: "confirmada" as const, pagamento: "isento" as const, forma: null, valor: null, comprovante: null, inscritoEm: "", informadoEm: null, pagoEm: null,
        temContribuicao: false, papel: p.papel, soEquipe: true, passado: true, podeCancelar: false,
        url: p.reuniao ? `/eventos/${p.eventoId}` : p.ritualNumero ? `/ritual/${p.ritualNumero}` : `/eventos/${p.eventoId}`,
      }))
    : [];
  const historico = [...itens.filter((i) => i.passado && i.situacao === "confirmada"), ...naEquipe]
    .sort((a, b) => (b.data + b.hora).localeCompare(a.data + a.hora));
  // O botão "Deixe sua avaliação" só aparece onde ainda não há avaliação
  const avaliadas = aba === "proximos" ? await inscricoesAvaliadas(historico.map((i) => i.inscricaoId)).catch(() => new Set<string>()) : new Set<string>();

  return (
    <div className="min-h-screen bg-fundo text-stone-900">
      <CabecalhoPublico instituto={instituto} saudacao={{ rotulo: "Minha conta", titulo: `Olá, ${u.nome.split(" ")[0]}` }} />
      <main className="mx-auto max-w-4xl px-4 pt-3 pb-8 sm:px-6 sm:py-12 lg:px-8">
        {/* No celular a saudação aparece no cabeçalho; aqui fica só para leitores de tela */}
        <header className="mb-6 max-sm:sr-only">
          <p className="text-xs font-semibold tracking-[0.14em] text-ouro-600 uppercase">Minha conta</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-stone-900 sm:text-3xl">Olá, {u.nome.split(" ")[0]}</h1>
        </header>

        <AbasMinhaConta aba={aba} />

        {faltando.length > 0 && (
          <Link href="/minha-conta/dados" className="group mb-4 flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 transition hover:bg-amber-100/70 sm:p-5">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-amber-500 text-white"><ClipboardList size={20} aria-hidden /></span>
            <span className="min-w-0 flex-1">
              <span className="block font-semibold text-amber-950">Complete seu cadastro</span>
              <span className="mt-0.5 block text-sm text-amber-900">Faltam: {faltando.join(", ")}. Leva menos de um minuto.</span>
            </span>
            <ChevronRight size={18} className="mt-3 shrink-0 text-amber-700 transition group-hover:translate-x-0.5" aria-hidden />
          </Link>
        )}

        {aba === "proximos" && saldo && saldo.saldo < 0 && (
          <Link href="/minha-conta?aba=creditos" className="mb-4 block rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800 ring-1 ring-red-200 transition hover:bg-red-100/70">
            Seu saldo de créditos está negativo ({saldo.saldo}). Toque para ver e regularizar com a coordenação.
          </Link>
        )}

        {aba === "proximos" && <ProximoRitualCard usuarioId={u.id} />}

        {aba === "proximos" && bonusAniversario && (
          <section className={`mb-6 rounded-2xl border p-4 sm:p-5 ${bonusAniversario.disponivel ? "border-fuchsia-200 bg-gradient-to-r from-fuchsia-50 via-violet-50 to-amber-50" : "border-violet-200 bg-violet-50/70"}`} aria-label="Bônus de aniversário">
            <div className="flex items-start gap-3">
              <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${bonusAniversario.disponivel ? "bg-fuchsia-600 text-white" : "bg-violet-600 text-white"}`}><Gift size={20} aria-hidden /></span>
              <div>
                <h2 className="font-semibold text-stone-900">{bonusAniversario.disponivel ? "Seu bônus de aniversário está disponível" : "Bônus de aniversário utilizado"}</h2>
                <p className="mt-0.5 text-sm text-stone-600">{bonusAniversario.disponivel ? `Use uma participação especial em qualquer ritual de ${bonusAniversario.mesNome}.` : `Sua participação especial de ${bonusAniversario.mesNome} já foi usada este ano.`}</p>
              </div>
            </div>
          </section>
        )}

        {aba === "proximos" && (
          <>
            <section aria-labelledby="titulo-proximas">
              <Lista
                titulo={{ id: "titulo-proximas", texto: "Inscrições confirmadas" }}
                vazio="Você ainda não confirmou participação em nenhum ritual futuro."
                itens={proximos}
                mostrarPagamento
                cancelar
                ocultarSituacao
              />
            </section>

            <section id="historico" aria-labelledby="titulo-historico" className="mt-10 border-t border-stone-200/80 pt-7 sm:mt-12 sm:pt-8">
              <h2 id="titulo-historico" className="mb-4 flex items-center gap-2 text-lg font-semibold tracking-tight text-stone-900">
                <History size={19} className="text-mata-700" aria-hidden /> Histórico de participações
              </h2>
              <Lista vazio="Nenhum ritual no seu histórico ainda." itens={historico} mostrarPagamento={false} historico avaliadas={avaliadas} sexo={u.sexo} />
            </section>
          </>
        )}

        {aba === "creditos" && saldo && (
          <AbaCreditos usuarioId={u.id} saldo={saldo} creditos={conta?.creditos ?? []} chavePix={pix.find((p) => p.padrao) ?? pix[0] ?? null} />
        )}
        {aba === "creditos" && !saldo && <p className="cartao text-center text-sm text-stone-400">Os créditos ainda não estão disponíveis. Tente de novo em instantes.</p>}
      </main>
      <RodapePublico instituto={instituto} enderecos={enderecos} telefones={telefones} redes={redes} apenasSocket />
    </div>
  );
}

function Lista({ itens, vazio, mostrarPagamento, cancelar = false, historico = false, ocultarSituacao = false, avaliadas, titulo, sexo }: { itens: ItemInscricao[]; vazio: string; mostrarPagamento: boolean; cancelar?: boolean; historico?: boolean; ocultarSituacao?: boolean; avaliadas?: Set<string>; sexo?: "masculino" | "feminino" | null; titulo?: { id: string; texto: string } }) {
  // Com título, a lista toda fica num único card: o título no topo e as inscrições separadas por uma linha
  const tituloNoCard = titulo && <h2 id={titulo.id} className="mb-4 text-lg font-semibold tracking-tight text-stone-900">{titulo.texto}</h2>;
  if (!itens.length) {
    // Com título, a seção some quando não há nada a mostrar
    if (titulo) return null;
    return <p className="cartao text-center text-sm text-stone-400">{vazio}</p>;
  }
  const lista = (
    <ul className={titulo ? "divide-y divide-stone-100" : "space-y-2.5"}>
      {itens.map((i) => (
        <li key={i.inscricaoId} className={titulo ? "py-4 first:pt-0 last:pb-0" : `cartao !p-4 ${historico ? "relative transition-shadow hover:shadow-md" : ""}`}>
          {historico && <Link href={i.soEquipe ? i.url : `/minha-conta/participacao/${i.inscricaoId}`} className="mb-2 block text-base font-semibold leading-snug text-stone-900 transition-colors hover:text-mata-700 after:absolute after:inset-0 after:content-[''] sm:hidden">{i.titulo}</Link>}
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3 sm:gap-5">
              <Link href={historico && !i.soEquipe ? `/minha-conta/participacao/${i.inscricaoId}` : i.url} className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-mata-900 ring-1 ring-stone-200 sm:h-28 sm:w-28 sm:rounded-2xl" aria-hidden tabIndex={-1}>
                {i.capa && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={urlImagem(i.capa, 320)} width={112} height={112} loading="lazy" decoding="async" alt="" className="h-full w-full object-cover" />
                )}
              </Link>
              <div className="min-w-0">
                <Link href={historico && !i.soEquipe ? `/minha-conta/participacao/${i.inscricaoId}` : i.url} className={`font-semibold text-stone-900 transition-colors hover:text-mata-700 sm:text-xl ${historico ? "hidden after:absolute after:inset-0 after:content-[''] sm:inline" : ""}`}>{i.titulo}</Link>
                <p className="mt-0.5 text-sm text-stone-600 sm:mt-1 sm:text-base">{dataPorExtenso(i.data)}</p>
                <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs font-medium text-stone-500 sm:mt-1 sm:text-sm">
                  {i.ritualNumero && (historico
                    ? <Link href={i.url} className="relative z-10 font-semibold tracking-wide text-violet-800 hover:underline">Ritual {formatarIdRitual(i.ritualNumero, null, null)}</Link>
                    : <span className="font-semibold tracking-wide text-violet-800">Ritual {formatarIdRitual(i.ritualNumero, null, null)}</span>)}
                  {i.ritualNumero && <span aria-hidden>·</span>}
                  <span>{dataCurta(i.data).slice(-4)}</span><span aria-hidden>·</span><span>{i.hora}</span>
                </p>
                {!ocultarSituacao && <div className="mt-2">{i.papel
                  ? <span className={`chip ${i.papel === "mestre" ? "bg-ouro-100 text-ouro-700" : "bg-violet-100 text-violet-800"}`}>{i.papel === "mestre" ? "Mestre" : sexo === "feminino" ? "Guardiã" : "Guardião"}</span>
                  : <span className={`chip ${SITUACAO[i.situacao].cor}`}>{SITUACAO[i.situacao].rotulo}</span>}</div>}
                <div className="mt-2 flex flex-wrap items-center gap-1.5 sm:hidden">
                  {mostrarPagamento && i.temContribuicao && i.pagamento !== "credito" && <span className={`chip gap-1 ${i.pagamento === "isento" ? "tag-isento" : ""} ${PAGAMENTO[i.pagamento].cor}`}><IconeStatusContribuicao situacao={i.pagamento} />{PAGAMENTO[i.pagamento].rotulo}</span>}
                </div>
              </div>
            </div>
            <div className="hidden flex-wrap items-center gap-1.5 sm:flex">
              {mostrarPagamento && i.temContribuicao && i.pagamento !== "credito" && (
                <span className={`chip gap-1 ${i.pagamento === "isento" ? "tag-isento" : ""} ${PAGAMENTO[i.pagamento].cor}`}><IconeStatusContribuicao situacao={i.pagamento} />{PAGAMENTO[i.pagamento].rotulo}</span>
              )}
            </div>
          </div>
          {historico && !i.soEquipe && !avaliadas?.has(i.inscricaoId) && <Link href={`/minha-conta/participacao/${i.inscricaoId}`} className="relative z-10 mt-3 ml-auto flex min-h-10 w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold btn-avaliacao sm:w-fit"><Star size={17} strokeWidth={2.4} /> Deixe sua avaliação</Link>}
          {((mostrarPagamento && i.temContribuicao) || (cancelar && i.podeCancelar)) && (
            <div className="mt-3 flex flex-col items-stretch gap-2 text-sm text-stone-500">
              {mostrarPagamento && i.temContribuicao && i.pagamento === "credito" && (
                <span className="flex flex-wrap items-center gap-2">
                  <span className={`chip gap-1 ${PAGAMENTO.credito.cor}`}><IconeStatusContribuicao situacao="credito" />{PAGAMENTO.credito.rotulo}</span>
                  Participação paga com 1 crédito
                </span>
              )}
              {mostrarPagamento && i.temContribuicao && i.pagamento === "aniversario" && <span>Participação confirmada com bônus de aniversário</span>}
              {mostrarPagamento && i.temContribuicao && (i.valor != null || i.comprovante || i.situacao === "confirmada" && ["pendente", "na_hora", "informado"].includes(i.pagamento)) && (
                <div className="flex w-full flex-col items-stretch gap-2.5 sm:ml-auto sm:w-fit sm:items-end sm:pr-1">
                  {i.pagamento !== "credito" && i.pagamento !== "aniversario" && i.valor != null && <span className="text-sm font-medium text-stone-600">Contribuição: <strong className="text-stone-900">{formatoReal(i.valor)}</strong></span>}
                  {i.comprovante && <BotaoComprovante id={i.comprovante} />}
                  {i.situacao === "confirmada" && (i.pagamento === "pendente" || i.pagamento === "na_hora" || (i.pagamento === "informado" && !i.comprovante)) && (
                    <Link href={`${i.url}?${i.pagamento === "informado" ? "pagar=1" : "contribuir=1"}`} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-700 active:scale-[0.98] sm:w-fit">
                      <Receipt size={16} /> {i.pagamento === "informado" ? "Informar comprovante" : "Realizar contribuição"}
                    </Link>
                  )}
                </div>
              )}
              {mostrarPagamento && i.temContribuicao && i.situacao === "espera" && i.pagamento === "pendente" && (
                <span className="text-xs text-stone-500">A contribuição será liberada quando sua vaga for confirmada.</span>
              )}
              {cancelar && i.podeCancelar && (i.pagamento === "credito" || i.pagamento === "na_hora" || !i.temContribuicao || (["pendente", "informado"].includes(i.pagamento) && !i.comprovante)) && <CancelarParticipacao eventoId={i.eventoId} className="self-start" alinhar="esquerda" />}
            </div>
          )}
        </li>
      ))}
    </ul>
  );
  return titulo ? <div className="cartao">{tituloNoCard}{lista}</div> : lista;
}

const dataHora = (iso: string) =>
  new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(iso)).replace(",", " às");

/** Texto de um grupo de créditos: o que foi usado, aguardando, cedido ou recebido. */
function resumoGrupo(g: { usados: number; aguardando: number; cedidos: number; recebidos: number }): string {
  return [
    g.usados ? `${g.usados} ${g.usados === 1 ? "usado" : "usados"}` : "",
    g.aguardando ? `${g.aguardando} aguardando pagamento` : "",
    g.cedidos ? `${g.cedidos} ${g.cedidos === 1 ? "cedido" : "cedidos"} para outra pessoa` : "",
    g.recebidos ? `${g.recebidos} ${g.recebidos === 1 ? "recebido" : "recebidos"} de outra pessoa` : "",
  ].filter(Boolean).join(" · ");
}

async function AbaCreditos({ usuarioId, saldo, creditos, chavePix }: { usuarioId: string; saldo: Awaited<ReturnType<typeof saldoDoUsuario>>; creditos: CreditoItem[]; chavePix: Awaited<ReturnType<typeof getDadosInstituto>>["pix"][number] | null }) {
  const preferencias = lerPreferenciasCreditos(await getInstituto());
  const limite = limiteCessao(saldo.saldo);
  const [pacotes, movimentos, planos, usuarios, destinatariosRecentes] = await Promise.all([
    pacotesComResumo(usuarioId),
    historicoCreditos({ usuarioId, limite: 30 }),
    listarPlanos(true),
    mapaUsuarios(),
    destinatariosRecentesCessao(usuarioId),
  ]);
  const nome = (id: string | null) => (id ? (usuarios.get(id)?.nome ?? "Outra pessoa") : "");
  const eventoIds = [...new Set(movimentos.flatMap((m) => (m.evento_id ? [m.evento_id] : [])))];
  const eventos = new Map((eventoIds.length ? await listarEventos({ ids: eventoIds.slice(0, 100) }) : []).map((e) => [e.$id, e]));
  // Número do crédito dentro do pacote (ex.: 1/5) de cada operação
  const rotulosCredito = await rotulosDosCreditos(movimentos.flatMap((m) => (m.credito_id ? [m.credito_id] : []))).catch(() => new Map<string, string>());
  const negativo = saldo.saldo < 0;
  // Créditos agrupados por pacote; as preferências definem se recebidos podem ser cedidos novamente.
  const grupos = new Map<string, { id: string; nome: string; disponiveis: number; usados: number; aguardando: number; cedidos: number; recebidos: number; cediveis: number }>();
  for (const c of creditos) {
    if (c.situacao === "cancelado") continue;
    const g = grupos.get(c.pacote_id) ?? { id: c.pacote_id, nome: c.pacoteNome ?? "Pacote", disponiveis: 0, usados: 0, aguardando: 0, cedidos: 0, recebidos: 0, cediveis: 0 };
    if (c.cedidoParaOutro) g.cedidos++;
    else if (c.situacao === "utilizado") g.usados++;
    else if (c.situacao === "bloqueado") g.aguardando++;
    else if (c.situacao === "disponivel") {
      g.disponiveis++;
      if (c.cedido_de) g.recebidos++;
      if (!c.cedido_de || preferencias.permitirRecessao) g.cediveis++;
    }
    grupos.set(c.pacote_id, g);
  }
  const gruposLista = [...grupos.values()];
  const cediveis: PacoteCedivel[] = gruposLista.filter((g) => g.cediveis > 0).map((g) => ({ id: g.id, nome: g.nome, cediveis: g.cediveis }));
  // Soma de todos os pacotes: cada crédito disponível vira uma unidade (círculo com ticket)
  const totais = gruposLista.reduce(
    (t, g) => ({ disponiveis: t.disponiveis + g.disponiveis, usados: t.usados + g.usados, aguardando: t.aguardando + g.aguardando, cedidos: t.cedidos + g.cedidos, recebidos: t.recebidos + g.recebidos }),
    { disponiveis: 0, usados: 0, aguardando: 0, cedidos: 0, recebidos: 0 },
  );
  const LIMITE_CIRCULOS = 40;

  return (
    <div className="space-y-10">
      {/* Saldo e créditos num só card: o número, uma unidade por crédito disponível e, embaixo, as ações */}
      <section aria-label="Saldo de créditos" className={`cartao !p-4 sm:!p-6 ${negativo ? "ring-2 ring-red-200" : ""}`}>
        <p className="flex flex-col items-center gap-1.5 sm:flex-row sm:items-baseline sm:gap-2.5">
          <span className={`text-5xl leading-none font-semibold tracking-tight tabular-nums ${negativo ? "text-red-700" : "text-mata-800"}`}>{saldo.saldo}</span>
          <span className="text-base font-medium text-stone-600">{Math.abs(saldo.saldo) === 1 ? "crédito" : "créditos"} no saldo</span>
        </p>
        {(() => {
          const detalhes = [
            saldo.saldo !== totais.disponiveis ? `${totais.disponiveis} ${totais.disponiveis === 1 ? "disponível" : "disponíveis"}` : "",
            // Usados e cedidos ficam nos cards de cada pacote; aqui só o que muda o saldo (aguardando, recebidos)
            resumoGrupo({ ...totais, usados: 0, cedidos: 0 }),
            saldo.debitos > 0 ? `${saldo.debitos} ${saldo.debitos === 1 ? "participação sem crédito" : "participações sem crédito"}` : "",
          ].filter(Boolean).join(" · ");
          return detalhes ? <p className="mt-2 text-center text-sm text-stone-500 sm:text-left">{detalhes}</p> : null;
        })()}
        {totais.disponiveis > 0 && (
          <div className="mt-5 flex flex-wrap items-center gap-2" role="img" aria-label={`${totais.disponiveis} ${totais.disponiveis === 1 ? "crédito disponível" : "créditos disponíveis"}`}>
            {Array.from({ length: Math.min(totais.disponiveis, LIMITE_CIRCULOS) }, (_, i) => (
              <span key={i} title="Crédito disponível" className="credito-disponivel grid size-9 place-items-center rounded-full">
                <Ticket size={16} aria-hidden />
              </span>
            ))}
            {totais.disponiveis > LIMITE_CIRCULOS && <span className="text-sm font-semibold text-stone-500 tabular-nums">+{totais.disponiveis - LIMITE_CIRCULOS}</span>}
          </div>
        )}
        {!gruposLista.length && <p className="mt-2 text-sm text-stone-500">Você ainda não tem créditos. Compre um pacote para usar nos próximos rituais.</p>}
        {saldo.debitosLista.length > 0 && (
          <div className="aviso-debitos mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-900 ring-1 ring-red-100">
            <p className="font-medium">Você participou sem crédito de:</p>
            <ul className={saldo.disponiveis > 0 ? "mt-2 space-y-2 text-red-800" : "mt-1 list-inside list-disc text-red-800"}>
              {saldo.debitosLista.map((d) => (
                <li key={d.inscricaoId} className={saldo.disponiveis > 0 ? "flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5" : undefined}>
                  <span>{d.ritualNumero ? `Ritual ${formatarIdRitual(d.ritualNumero, null, null)}: ` : ""}{d.titulo} · {dataCurta(d.data)}</span>
                  {saldo.disponiveis > 0 && <QuitarDebito inscricaoId={d.inscricaoId} origem={d.origem} />}
                </li>
              ))}
            </ul>
            {saldo.disponiveis > 0 && saldo.debitosLista.length > 1 && <div className="mt-3 flex justify-end"><QuitarTodosDebitos debitos={saldo.debitosLista.length} disponiveis={saldo.disponiveis} /></div>}
            <p className="mt-2 text-xs text-red-700">{saldo.disponiveis > 0 ? "Use os créditos do seu saldo para quitar." : preferencias.quitarDebitosNaCompra ? "Compre um pacote: ele quita isso automaticamente." : "Compre um pacote para quitar com seus créditos."}</p>
          </div>
        )}
        {/* Ações: no mobile, Comprar (principal) em largura total em cima e Ceder embaixo; no desktop, Ceder à esquerda e Comprar à direita. Ao abrir um painel, o outro botão sai da linha */}
        <div className="mt-6 grid gap-2.5 border-t border-stone-100 pt-5 sm:flex sm:flex-wrap sm:justify-end [&:has(>[data-painel])>button]:hidden">
          {preferencias.cessaoAtiva && limite > 0 && cediveis.length > 0 && <CederCreditos pacotes={cediveis} limite={limite} permitirRecessao={preferencias.permitirRecessao} destinatariosRecentes={destinatariosRecentes} className="h-11 flex-1 sm:h-10 sm:flex-none" />}
          <ComprarPacote planos={planos.map((p) => ({ id: p.$id, nome: p.nome, quantidade: p.quantidade, valor: p.valor, descricao: p.descricao, destaque: !!p.destaque }))} chavePix={chavePix} className="botao-comprar-destaque h-12 max-sm:order-first sm:h-10" />
        </div>
      </section>

      <section>
        <h2 className="mb-3 flex items-center gap-2 text-lg font-semibold tracking-tight text-stone-900"><Package size={19} className="text-mata-700" aria-hidden /> Meus pacotes</h2>
        {!pacotes.length ? <p className="cartao text-center text-sm text-stone-400">Nenhum pacote comprado ainda.</p> : (
          // Desktop: 2 colunas com 2 pacotes, 3 colunas com 3 ou mais
          <ul className={`grid gap-2 ${pacotes.length === 2 ? "sm:grid-cols-2" : pacotes.length >= 3 ? "sm:grid-cols-2 lg:grid-cols-3" : ""}`}>
            {pacotes.map((p) => (
              <li key={p.$id} className="cartao !p-3 sm:!p-3.5">
                <div className="flex items-center gap-3">
                  <span className="grid size-14 shrink-0 place-items-center rounded-xl bg-violet-100 text-violet-700"><Ticket size={26} aria-hidden /></span>
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="min-w-0 truncate text-sm font-semibold text-stone-900">{p.nome ?? "Pacote"}</p>
                      <span className={`chip shrink-0 ${(pacoteInativo(p) ? ROTULO_PACOTE_INATIVO : ROTULO_PACOTE[p.situacao]).cor}`}>{(pacoteInativo(p) ? ROTULO_PACOTE_INATIVO : ROTULO_PACOTE[p.situacao]).rotulo}</span>
                    </div>
                    <p className="text-xs text-stone-500">{p.situacao === "pago" ? `${p.disponiveis} disponíveis, ${p.utilizados} usados${p.cedidos ? `, ${p.cedidos} cedidos` : ""}` : `${p.quantidade} ${p.quantidade === 1 ? "crédito" : "créditos"}`}</p>
                    <div className="flex items-center justify-between gap-2 text-xs text-stone-500">
                      <p>{p.valor != null ? `${formatoReal(p.valor)} · ` : ""}{dataHora(p.$createdAt)}</p>
                      {p.comprovante_file_id && <BotaoComprovante id={p.comprovante_file_id} />}
                    </div>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="historico-neutro">
        <h2 className="mb-3 flex items-center gap-2 border-b border-stone-400/25 pb-3 text-lg font-semibold tracking-tight"><History size={19} className="text-mata-700" aria-hidden /> Histórico</h2>
        {!movimentos.length ? <p className="cartao text-center text-sm text-stone-400">Nenhuma movimentação ainda.</p> : (
          <ul className="divide-y divide-stone-400/25 text-sm">
            {movimentos.map((m) => {
              const e = m.evento_id ? eventos.get(m.evento_id) : undefined;
              // Na cessão, a outra pessoa aparece com uma miniatura do avatar antes do nome
              const outroId = m.acao === "cessao" ? (m.de_usuario === usuarioId ? m.para_usuario : m.de_usuario) : null;
              const outro = outroId ? usuarios.get(outroId) : undefined;
              const rotuloCredito = m.credito_id ? rotulosCredito.get(m.credito_id) : undefined;
              const detalhe = [rotuloCredito ? `Crédito ${rotuloCredito}` : "", e?.titulo, m.observacao].filter(Boolean).join(" · ");
              return (
                <li key={m.$id} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
                  <Ticket size={16} className="mt-0.5 shrink-0 text-mata-600" aria-hidden />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span>
                      {ROTULO_ACAO[m.acao]}
                      {outroId && (
                        <span>
                          {" · "}{m.de_usuario === usuarioId ? "para" : "de"}{" "}
                          <Avatar nome={nome(outroId)} foto={outro?.foto ?? null} tamanho={18} leve className="mx-0.5 inline-grid -translate-y-px align-middle !ring-1 text-[8px]" />
                          {" "}{nome(outroId)}
                        </span>
                      )}
                      {detalhe && <span> · {detalhe}</span>}
                    </span>
                    <span className="texto-secundario text-xs tabular-nums">{dataHora(m.$createdAt)}</span>
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
