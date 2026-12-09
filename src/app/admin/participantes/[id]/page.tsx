import Link from "next/link";
import { notFound } from "next/navigation";
import { Clock, History, IdCard, Mail, MessageCircle, Wallet, Ticket } from "lucide-react";
import { createAdminClient } from "@/lib/appwrite";
import { exigir } from "@/lib/auth";
import { PERFIS, PODE } from "@/lib/config";
import { ocultarCpf } from "@/lib/cpf";
import { creditosESaldo, detalhesDosCreditos, listarPlanos, pacotesComResumo } from "@/lib/creditos";
import { pacoteInativo, ROTULO_CREDITO, ROTULO_PACOTE } from "@/lib/creditos-rotulos";
import { getDadosInstituto } from "@/lib/data";
import { dataCurta } from "@/lib/format";
import { inscricoesComEventos, inscricoesDe } from "@/lib/inscricoes";
import { participacoesNaEquipe, presencasEmReunioes } from "@/lib/guarnicao";
import { ehParticipante, listarTodasAsPessoas, mapaUsuarios, perfilDosLabels, prefsDe } from "@/lib/usuarios";
import { Titulo } from "@/components/Titulo";
import { BotaoVoltar } from "@/components/BotaoVoltar";
import { Avatar } from "@/components/Avatar";
import { EditarParticipante } from "./EditarParticipante";
import { FichaCompleta } from "./FichaCompleta";
import { InscricoesDoParticipante } from "./InscricoesDoParticipante";
import { AnotacaoInscricao } from "@/app/admin/eventos/AnotacaoInscricao";
import { LancarPacote, QuitarDebito } from "@/app/admin/creditos/Cliente";
import { GerenciarCreditos } from "./GerenciarCreditos";
import { MesclarContas } from "./MesclarContas";
import { rotuloExperiencia } from "@/lib/perfil-extra";
import { historicoContribuicoes } from "@/lib/historico-inscricoes";

const formatoReal = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/** Ficha do participante: dados de cadastro, rituais de que participou e pagamentos. */
export default async function FichaParticipante({ params }: PageProps<"/admin/participantes/[id]">) {
  const eu = await exigir(PODE.editarEventos);
  const { id } = await params;
  const { users } = createAdminClient();
  const conta = await users.get({ userId: id }).catch(() => null);
  const perfilEquipe = conta ? perfilDosLabels(conta.labels) : null;
  if (!conta || (!ehParticipante(conta.labels) && !perfilEquipe)) notFound();
  const p = prefsDe(conta.prefs);
  const nome = conta.name || conta.email;
  const bruto = (conta.prefs ?? {}) as Record<string, unknown>;
  const pessoasParaMesclar = eu.perfil === "admin"
    ? (await listarTodasAsPessoas()).filter((x) => x.id !== id).map((x) => ({ id: x.id, nome: x.nome, foto: x.foto })).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"))
    : [];
  const mescladas = Array.isArray(bruto.contas_mescladas) ? (bruto.contas_mescladas as { nome?: string; em?: string }[]) : [];

  const [itens, { instituto, pix }, usuarios, inscricoesParaAnotacoes, reunioes] = await Promise.all([inscricoesComEventos(id), getDadosInstituto(), mapaUsuarios(), inscricoesDe(id), presencasEmReunioes(id).catch(() => [])]);
  const idsListados = new Set([...itens.map((i) => i.eventoId), ...reunioes.map((r) => r.eventoId)]);
  const naEquipe = await participacoesNaEquipe(id, idsListados).catch(() => []);
  // Origem dos créditos usados nas reuniões (pacote e quem comprou/cedeu), para o modal da presença
  const detalhesCreditoReuniao = await detalhesDosCreditos(reunioes.flatMap((r) => (r.creditoId ? [r.creditoId] : []))).catch(() => new Map());
  const origemCreditoReuniao: Record<string, { rotulo: string; pacote: string; pessoa: string }> = {};
  for (const [creditoId, d] of detalhesCreditoReuniao) {
    origemCreditoReuniao[creditoId] = {
      rotulo: d.rotulo, pacote: d.pacoteNome,
      pessoa: d.recebidoDe ? `Recebido de ${usuarios.get(d.recebidoDe)?.nome ?? "outra pessoa"}` : d.compradorId !== id ? `Comprado originalmente por ${usuarios.get(d.compradorId)?.nome ?? "outra pessoa"}` : "Pacote comprado",
    };
  }
  // Anotações internas só são enviadas ao navegador nesta ficha administrativa.
  const anotacoesPorInscricao = Object.fromEntries(inscricoesParaAnotacoes.map((i) => [i.$id, i.anotacao ?? null]));
  const trilhaContribuicoes = await historicoContribuicoes({ usuarioId: id }, usuarios);
  // Créditos: se o banco dos créditos ainda não existe, a ficha segue sem o cartão
  // creditosESaldo lê os créditos da pessoa uma vez só (antes: uma leitura para o saldo e outra para a lista)
  const credito = await Promise.all([creditosESaldo(id), pacotesComResumo(id), listarPlanos(true), listarTodasAsPessoas(), mapaUsuarios()])
    .then(([{ saldo, creditos }, pacotes, planos, pessoas, usuarios]) => {
      // Pacote inativo (sem crédito disponível) há mais de 30 dias não aparece na ficha nem entra na contagem das unidades de crédito
      const limite = new Date().getTime() - 30 * 24 * 60 * 60 * 1000;
      const aposentados = new Set(pacotes.filter((p) => pacoteInativo(p) && creditos.filter((c) => c.pacote_id === p.$id).every((c) => new Date(c.$updatedAt).getTime() < limite)).map((p) => p.$id));
      return { saldo, creditos, creditosAtivos: creditos.filter((c) => !aposentados.has(c.pacote_id)), pacotes, pacotesAtivos: pacotes.filter((p) => !aposentados.has(p.$id)), planos, pessoas, usuarios };
    })
    .catch(() => null);
  const historico = itens.filter((i) => i.passado && i.situacao === "confirmada");
  const comContribuicao = itens.filter((i) => i.temContribuicao);
  // Total contribuído = participações avulsas pagas (as quitadas com crédito de pacote não contam, o pacote já entrou) + pacotes comprados e pagos
  const totalAvulsas = comContribuicao.filter((i) => i.pagamento === "pago" && i.forma !== "pacote").reduce((s, i) => s + (i.valor ?? 0), 0);
  const totalPacotes = (credito?.pacotes ?? []).filter((x) => x.situacao === "pago").reduce((s, x) => s + (x.valor ?? 0), 0);
  const totalPago = totalAvulsas + totalPacotes;
  const emAberto = comContribuicao.filter((i) => i.pagamento === "pendente" || i.pagamento === "informado" || i.pagamento === "na_hora").length;

  const whatsapp = p.telefone ? `https://wa.me/${(p.telefone.replace(/\D/g, "").startsWith("55") ? "" : "55") + p.telefone.replace(/\D/g, "")}` : null;
  // Ficha completa: o que não aparece no topo (WhatsApp, e-mail e CPF já estão lá)
  const dados: [string, string | null, boolean?][] = [
    ["Endereço", p.endereco, true],
    ["Cidade", p.cidade ? `${p.cidade}${p.estado ? ` - ${p.estado}` : ""}` : p.estado],
    ["Profissão", p.profissao],
    ["Nascimento", p.data_nascimento ? dataCurta(p.data_nascimento) : null],
    ["Gênero", p.sexo ? (p.sexo === "masculino" ? "Masculino" : "Feminino") : null],
    ["Cadastro em", dataCurta(conta.$createdAt.slice(0, 10))],
    ...(typeof bruto.conta_rapida_assumida_em === "string" ? [["Cadastro rápido assumido pela pessoa em", dataCurta(bruto.conta_rapida_assumida_em.slice(0, 10))] as [string, string | null]] : []),
    ...(mescladas.length ? [["Contas mescladas", mescladas.map((m) => `${m.nome ?? "Conta"}${m.em ? ` (${dataCurta(m.em.slice(0, 10))})` : ""}`).join(", "), true] as [string, string | null, boolean]] : []),
    ["Experiência com ayahuasca", rotuloExperiencia(p.experiencia_ayahuasca)],
    ["Motivação para participar", p.motivacao, true],
    ["Expectativas", p.expectativas, true],
  ];

  const saldoCreditos = credito?.saldo.saldo ?? 0;
  const kpis: { rotulo: string; valor: string | number; Icone: typeof History; cor: string; destino?: string; negativo?: boolean }[] = [
    { rotulo: "Rituais participados", valor: historico.length, Icone: History, cor: "bg-mata-50 text-mata-600" },
    // Saldo de créditos (positivo ou negativo); o card leva para a seção de créditos
    { rotulo: "Saldo de créditos", valor: saldoCreditos > 0 ? `+${saldoCreditos}` : String(saldoCreditos), Icone: Ticket, cor: saldoCreditos < 0 ? "bg-red-50 text-red-600" : "bg-sky-50 text-sky-600", destino: credito ? "#creditos" : undefined, negativo: saldoCreditos < 0 },
    { rotulo: "Pagamentos em aberto", valor: emAberto, Icone: Clock, cor: "bg-amber-50 text-amber-600" },
    { rotulo: "Total contribuído", valor: formatoReal(totalPago), Icone: Wallet, cor: "bg-emerald-50 text-emerald-600" },
  ];

  // Celular: número acima do rótulo, à esquerda do ícone. Computador: cards em coluna, como antes.
  const cardsKpi = (celular: boolean) => (
    <div className={celular ? "grid grid-cols-2 gap-3 lg:hidden" : "hidden grid-cols-2 gap-3 lg:grid"}>
      {kpis.map(({ rotulo, valor, Icone, cor, destino, negativo }) => {
        const miolo = celular ? (
          <>
            <div className="min-w-0">
              <p className={`text-xl leading-tight font-semibold tracking-tight tabular-nums ${negativo ? "text-red-700" : "text-stone-900"}`}>{valor}</p>
              <p className="mt-0.5 text-[13px] leading-snug text-stone-500">{rotulo}</p>
            </div>
            <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${cor}`}><Icone size={17} /></span>
          </>
        ) : (
          <>
            <span className={`grid h-9 w-9 place-items-center rounded-xl ${cor}`}><Icone size={17} /></span>
            <p className="text-[13px] text-stone-500">{rotulo}</p>
            <p className={`text-xl font-semibold tracking-tight tabular-nums ${negativo ? "text-red-700" : "text-stone-900"}`}>{valor}</p>
          </>
        );
        const classe = celular ? "cartao flex items-center justify-between gap-2 p-4" : "cartao flex flex-col items-start gap-2 p-4";
        return destino ? (
          <a key={rotulo} href={destino} className={`${classe} transition active:scale-[0.98] hover:border-stone-300`}>{miolo}</a>
        ) : (
          <div key={rotulo} className={classe}>{miolo}</div>
        );
      })}
    </div>
  );

  return (
    <>
      <Titulo voltar={<BotaoVoltar fallback="/admin/participantes" />} sobre={perfilEquipe ? "Equipe" : "Participante"} titulo="Ficha do participante" />

      <div className="ficha-participante space-y-6">
        {/* Duas colunas independentes: à esquerda ficha + créditos; à direita indicadores + inscrições. Expandir a ficha só empurra os créditos. */}
        <div className="grid items-start gap-6 lg:grid-cols-2">
          <div className="space-y-6">
            {/* Topo: avatar à esquerda; nome, WhatsApp, e-mail e CPF à direita */}
            <section className="cartao">
              <div className="flex items-start gap-4 sm:gap-6">
                <Avatar nome={nome} foto={p.foto_file_id} tamanho={96} className="participante-avatar" />
                <div className="min-w-0 flex-1">
                  <h2 className="text-xl font-semibold tracking-tight text-stone-900 sm:text-2xl">{nome}</h2>
                  {(perfilEquipe || !conta.status) && (
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      {perfilEquipe && <span className="chip bg-stone-100 text-stone-600">Equipe · {PERFIS.find((x) => x.id === perfilEquipe)?.nome}</span>}
                      {!conta.status && <span className="chip bg-red-50 text-red-700">Conta desativada</span>}
                    </div>
                  )}
                  <ul className="mt-3 space-y-1.5 text-sm">
                    <li className="flex items-center gap-2 text-stone-700">
                      <MessageCircle size={15} className="shrink-0 text-emerald-600" />
                      {whatsapp ? (
                        <a href={whatsapp} target="_blank" rel="noopener noreferrer" className="truncate hover:text-mata-700 hover:underline">{p.telefone}</a>
                      ) : (
                        <span className="text-stone-400">WhatsApp não informado</span>
                      )}
                    </li>
                    <li className="flex items-center gap-2 text-stone-700">
                      <Mail size={15} className="shrink-0 text-stone-400" />
                      <a href={`mailto:${conta.email}`} title={conta.email} className="email-fade min-w-0 truncate hover:text-mata-700 hover:underline">{conta.email}</a>
                    </li>
                    <li className="flex items-center gap-2 text-stone-700">
                      <IdCard size={15} className="shrink-0 text-stone-400" />
                      {p.cpf ? <span className="tabular-nums">CPF {ocultarCpf(p.cpf)}</span> : <span className="text-stone-400">CPF não informado</span>}
                    </li>
                  </ul>
                </div>
              </div>

              <FichaCompleta>
                <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
                  {dados.map(([rotulo, valor, largo]) => (
                    <div key={rotulo} className={largo ? "sm:col-span-2" : ""}>
                      <dt className="text-xs text-stone-400">{rotulo}</dt>
                      <dd className="break-words whitespace-pre-line text-stone-800">{valor ?? <span className="text-stone-300">Não informado</span>}</dd>
                    </div>
                  ))}
                </dl>
                <div className="mt-4 space-y-2 sm:max-w-xs">
                  {perfilEquipe ? (
                    <Link href="/admin/usuarios" className="btn-secundario w-full">Gerenciar em Usuários</Link>
                  ) : (
                    <EditarParticipante
                      userId={id}
                      podeTrocarEmail={eu.perfil === "admin"}
                      dados={{
                        // O CPF completo não vai para o navegador: o formulário só troca o número se pedirem
                        nome, email: conta.email, telefone: p.telefone, sexo: p.sexo, cpfMascarado: p.cpf ? ocultarCpf(p.cpf) || null : null, dataNascimento: p.data_nascimento,
                        endereco: p.endereco, estado: p.estado, cidade: p.cidade, profissao: p.profissao,
                        experiencia: p.experiencia_ayahuasca, motivacao: p.motivacao, expectativas: p.expectativas,
                      }}
                    />
                  )}
                  {eu.perfil === "admin" && <MesclarContas id={id} pessoas={pessoasParaMesclar} />}
                </div>
              </FichaCompleta>
            </section>

            {cardsKpi(true)}

            {credito && (
              <section id="creditos" className="cartao scroll-mt-20 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="cartao-titulo">Créditos</h2>
                  </div>
                  <LancarPacote
                    pessoaFixa={{ id, nome }}
                    planos={credito.planos.map((x) => ({ id: x.$id, nome: x.nome, quantidade: x.quantidade, valor: x.valor }))}
                    pessoas={[]}
                  />
                </div>

                {credito.saldo.debitosLista.length > 0 && (
                  <div className="debito-participante-lista rounded-xl bg-red-50 px-3.5 pt-3.5 pb-1 ring-1 ring-red-100 sm:px-4 sm:pt-4">
                    <div className="mb-1 flex items-center justify-between gap-3">
                      <p className="text-sm font-semibold text-red-900">Participações sem crédito</p>
                      <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-semibold tabular-nums text-red-800">{credito.saldo.debitosLista.length}</span>
                    </div>
                    <ul className="debito-participante-divisores divide-y divide-red-200/70">
                      {credito.saldo.debitosLista.map((d) => (
                        <li key={d.inscricaoId} className="debito-participante-item flex flex-col gap-2.5 py-3 sm:flex-row sm:items-center sm:justify-between">
                          <div className="min-w-0">
                            <Link href={`/admin/eventos/${d.eventoId}`} className="block text-sm font-semibold leading-snug text-red-900 hover:underline">{d.titulo}</Link>
                            <p className="mt-0.5 text-xs tabular-nums text-red-700">{dataCurta(d.data)}</p>
                          </div>
                          <div className="self-end sm:shrink-0 sm:self-auto"><QuitarDebito inscricaoId={d.inscricaoId} temCredito={credito.saldo.disponiveis > 0} origem={d.origem} /></div>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {credito.creditos.length > 0 && (() => {
                  // Uma bolinha por crédito, disponíveis primeiro: disponível = verde, cedido = mostarda, usado = neutro, aguardando pagamento = âmbar claro
                  const bolinhas = [...credito.creditosAtivos]
                    .map((c) => (c.cedidoParaOutro ? { chave: "cedido", rotulo: "Cedido", classe: "cedido" }
                      : c.situacao === "disponivel" ? { chave: "disponivel", rotulo: "Disponível", classe: "disponivel" }
                      : c.situacao === "utilizado" ? { chave: "utilizado", rotulo: "Utilizado", classe: "utilizado" }
                      : { chave: "bloqueado", rotulo: "Aguardando pagamento", classe: "bloqueado" }))
                    .sort((a, b) => ["disponivel", "bloqueado", "cedido", "utilizado"].indexOf(a.chave) - ["disponivel", "bloqueado", "cedido", "utilizado"].indexOf(b.chave));
                  const mostradas = bolinhas.slice(0, 40);
                  return (
                    <GerenciarCreditos
                pessoaId={id}
                nome={nome}
                pacotes={credito.pacotesAtivos.map((x) => ({
                  id: x.$id,
                  nome: x.nome ?? "Pacote",
                  quantidade: x.quantidade,
                  valor: x.valor,
                  situacao: x.situacao,
                  origem: x.origem,
                  criadoEm: x.$createdAt,
                  descricao: (x.plano_id ? credito.planos.find((p) => p.$id === x.plano_id)?.descricao : null) || x.observacao || null,
                  disponiveis: x.disponiveis,
                  bloqueados: x.bloqueados,
                  utilizados: x.utilizados,
                  cedidos: x.cedidos,
                }))}
                pessoas={credito.pessoas.map((x) => ({ id: x.id, nome: x.nome, foto: x.foto })).sort((x, y) => x.nome.localeCompare(y.nome, "pt-BR"))}
                creditos={credito.creditosAtivos.map((c) => ({
                  id: c.$id,
                  rotulo: c.rotulo,
                  situacao: c.situacao,
                  cedidoParaOutro: c.cedidoParaOutro,
                  titularNome: credito.usuarios.get(c.titular_id)?.nome ?? null,
                  detalhe: c.situacao === "utilizado" && c.evento ? `Usado em ${c.evento.titulo}` : (c.pacoteNome ?? "Pacote"),
                }))}
              >
                    <div className="mb-3 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                      <span className={`text-3xl leading-none font-bold tabular-nums ${credito.saldo.saldo < 0 ? "text-red-700" : "text-mata-800"}`}>{credito.saldo.saldo}</span>
                      <span className="text-sm font-semibold text-stone-700">{credito.saldo.saldo === 1 ? "crédito de saldo" : "créditos de saldo"}</span>
                      <span className="text-xs text-stone-500">
                        {credito.saldo.disponiveis} disponíveis
                        {credito.saldo.bloqueados > 0 && ` · ${credito.saldo.bloqueados} aguardando pagamento`}
                        {credito.saldo.debitos > 0 && ` · ${credito.saldo.debitos} sem crédito`}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5" role="img" aria-label={`${credito.saldo.disponiveis} créditos disponíveis de ${credito.creditosAtivos.length}`}>
                      {mostradas.map((b, i) => (
                    <span key={i} title={b.rotulo} className={`credito-bolinha ${b.classe} grid h-6 w-6 place-items-center rounded-full`}>
                      <Ticket size={13} aria-hidden />
                    </span>
                  ))}
                      {bolinhas.length > mostradas.length && <span className="text-xs font-semibold text-stone-500">+{bolinhas.length - mostradas.length}</span>}
                    </div>
                    <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-stone-600" aria-label="Legenda dos créditos">
                      {[["disponivel", "Disponível"], ...(bolinhas.some((b) => b.chave === "bloqueado") ? [["bloqueado", "Aguardando pagamento"]] : []), ["cedido", "Cedido"], ["utilizado", "Usado"]].map(([estado, rotulo]) => <span key={estado} className="inline-flex items-center gap-1.5"><span className={`credito-bolinha ${estado} h-2.5 w-2.5 rounded-full`} aria-hidden />{rotulo}</span>)}
                    </div>
                    </GerenciarCreditos>
                  );
                })()}


                {credito.pacotesAtivos.length > 0 && (() => {
                  const vigentes = credito.pacotesAtivos.filter((x) => x.situacao !== "cancelado" && !pacoteInativo(x));
                  return (
                    <div className="space-y-1.5 text-xs text-stone-500">
                      <p>Pacotes ativos:</p>
                      {vigentes.length > 0 ? (
                        <ul className="space-y-1">
                          {vigentes.map((x) => (
                            <li key={x.$id} className="flex flex-wrap items-center gap-2">
                              <span>{x.nome ?? "Pacote"} ({x.quantidade})</span>
                              <span className={`chip ${ROTULO_PACOTE[x.situacao].cor}`}>{ROTULO_PACOTE[x.situacao].rotulo}</span>
                            </li>
                          ))}
                        </ul>
                      ) : <p className="text-stone-400">Nenhum pacote ativo.</p>}
                      <Link href={`/admin/creditos?q=${encodeURIComponent(nome)}`} className="inline-block font-medium text-mata-700 hover:underline">Gerenciar em Créditos</Link>
                    </div>
                  );
                })()}
                {!credito.creditos.length && !credito.saldo.debitosLista.length && <p className="text-sm text-stone-400">Esta pessoa ainda não tem créditos.</p>}
              </section>
            )}

            <AnotacaoInscricao usuarioId={id} inicial={typeof bruto.anotacao_interna === "string" ? bruto.anotacao_interna : null} />
          </div>
          <div className="space-y-6">
            {cardsKpi(false)}

            <section className="cartao overflow-hidden p-0 sm:p-0">
              <div className="border-b border-stone-100 px-5 py-4 sm:px-6">
                <h2 className="cartao-titulo">Inscrições e contribuições</h2>
                <p className="cartao-sub">Últimas 5 participações. Toque numa para ver a contribuição, o comprovante e as ações.</p>
              </div>
              <InscricoesDoParticipante itens={itens} reunioes={[...reunioes, ...naEquipe]} origemCreditoReuniao={origemCreditoReuniao} pessoa={{ id, nome, foto: p.foto_file_id }} anotacoesPorInscricao={anotacoesPorInscricao} historicoContribuicoes={trilhaContribuicoes} valorContribuicao={instituto.valor_contribuicao ?? null} podeIsentar={eu.perfil === "admin"} chavePix={pix.find((c) => c.padrao) ?? pix[0] ?? null} saldoCredito={credito ? { disponiveis: credito.saldo.disponiveis, debitos: credito.saldo.debitos, saldo: credito.saldo.saldo } : null} />
            </section>
          </div>
        </div>
      </div>
    </>
  );
}
