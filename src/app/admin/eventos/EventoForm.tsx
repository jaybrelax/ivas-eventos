"use client";

import { startTransition, useActionState, useEffect, useId, useState } from "react";
import Link from "next/link";
import { createPortal } from "react-dom";
import { CalendarDays, Check, ChevronDown, FileText, Flame, Hash, Maximize2, Sparkles, SquarePen, Tags, X, ImagePlus, Megaphone, Shield, Star, Ticket, Trash2, Users, type LucideIcon } from "lucide-react";
import "./evento-form.css";
import { IconeGenero } from "@/components/genero";
import { IconeTipo } from "@/components/IconeTipo";
import { InfoRitual } from "@/components/InfoRitual";
import { salvarEvento } from "./actions";
import { gerarCapaComIA } from "./ia-actions";
import { Aviso, Carregando } from "@/components/ui";
import { useImagem } from "@/components/useImagem";
import type { Endereco, Evento, Instituto, Pessoa, TagEvento, TipoEvento } from "@/lib/types";
import { EscolhaEquipe } from "./Equipe";
import { EditorDescricao } from "./EditorDescricao";
import { formatarIdRitual } from "@/lib/format";
import { urlImagem } from "@/lib/links";

type Props = {
  evento?: Partial<Evento> & { $id?: string };
  tipos: TipoEvento[];
  /** Tags de evento: o texto de cada uma complementa a descrição do evento. */
  tags?: TagEvento[];
  enderecos: Endereco[];
  equipe: Pessoa[];
  podeNumerar: boolean;
  /** Lista de guardiões do evento (incluir, retirar, espera), mostrada dentro do grupo Guarnição. */
  guarnicao?: React.ReactNode;
  /** Lista de participantes (incluir, retirar, pagamento), mostrada dentro do grupo Participantes. */
  participantes?: React.ReactNode;
  /** Textos fixos de Configurações › Informações, que aparecem na página de todo ritual. */
  informacoes?: Pick<Instituto, "info_rituais" | "info_contribuicao" | "valor_contribuicao">;
  podeConfigurar?: boolean;
  /** Há chave da OpenAI cadastrada: libera o botão “Gerar com IA” da capa. */
  iaPronta?: boolean;
  /** Renumeração dos próximos rituais, exibida dentro do grupo Numeração. */
  renumerar?: React.ReactNode;
};

function Bloco({
  id,
  titulo,
  sub,
  icone: Icone,
  children,
}: {
  id?: string;
  titulo: string;
  sub?: string;
  icone?: LucideIcon;
  children: React.ReactNode;
}) {
  return (
    <section id={id} className="cartao evento-form-secao">
      <header className="evento-form-secao-cabecalho">
        {Icone && (
          <span className="evento-form-secao-icone">
            <Icone size={19} aria-hidden />
          </span>
        )}
        <div>
          <h2 className="cartao-titulo">{titulo}</h2>
          {sub && <p className="cartao-sub">{sub}</p>}
        </div>
      </header>
      <div className="evento-form-secao-conteudo">{children}</div>
    </section>
  );
}

/**
 * Grupo que se recolhe (cascata): o cabeçalho fica sempre à vista e o conteúdo abre e fecha.
 * Os campos dentro continuam no formulário e são enviados mesmo com o grupo fechado (só ficam escondidos).
 * `visivel` fica fora da parte recolhida, para campos que precisam estar sempre à mostra.
 */
function BlocoRecolhivel({
  id,
  titulo,
  sub,
  icone: Icone,
  visivel,
  children,
}: {
  id?: string;
  titulo: string;
  sub?: string;
  icone: LucideIcon;
  visivel?: React.ReactNode;
  children: React.ReactNode;
}) {
  const [aberto, setAberto] = useState(false);
  const conteudoId = useId();
  return (
    <section id={id} className="cartao evento-form-secao evento-form-recolhivel">
      <button
        type="button"
        onClick={() => setAberto((v) => !v)}
        aria-expanded={aberto}
        aria-controls={conteudoId}
        className="evento-form-secao-cabecalho w-full cursor-pointer text-left select-none"
      >
        <span className="evento-form-secao-icone"><Icone size={19} aria-hidden /></span>
        <span className="min-w-0 flex-1">
          <span className="cartao-titulo block">{titulo}</span>
          {sub && <span className="cartao-sub block">{sub}</span>}
        </span>
        <ChevronDown size={18} className={`mt-2.5 shrink-0 text-stone-400 transition ${aberto ? "rotate-180" : ""}`} />
      </button>
      {/* Sempre à vista, mesmo com o grupo fechado */}
      {visivel && <div className="evento-form-secao-conteudo">{visivel}</div>}
      {/* Fechado só esconde: os campos continuam no formulário e são enviados */}
      <div id={conteudoId} className="evento-form-secao-conteudo" hidden={!aberto}>{children}</div>
    </section>
  );
}

export function EventoForm({ evento, tipos, tags, enderecos, equipe, podeNumerar, guarnicao, participantes, informacoes, podeConfigurar = false, iaPronta = false, renumerar }: Props) {
  const [estado, acao, pendente] = useActionState(salvarEvento, undefined);
  const [secaoAtiva, setSecaoAtiva] = useState("evento-dados");
  useEffect(() => {
    const sincronizar = () => setSecaoAtiva(window.location.hash.slice(1) || "evento-dados");
    sincronizar();
    window.addEventListener("hashchange", sincronizar);
    return () => window.removeEventListener("hashchange", sincronizar);
  }, []);
  const padrao = enderecos.find((e) => e.padrao) ?? enderecos[0];
  const [endSel, setEndSel] = useState<string>(
    evento?.endereco_livre ? "__livre" : (evento?.endereco_id ?? padrao?.$id ?? "__livre"),
  );
  const [tipoId, setTipoId] = useState(evento?.tipo_id ?? tipos[0]?.$id ?? "");
  const [tagsSel, setTagsSel] = useState<string[]>(evento?.tags ?? []);
  const [guarnicaoAtiva, setGuarnicaoAtiva] = useState(!!evento?.guarnicao_ativa);
  const tipo = tipos.find((t) => t.$id === tipoId);
  // Guarnição: tipos que contam como ritual ou eventos de outros tipos com a guarnição ligada à mão
  const comGuarnicao = !!tipo && !tipo.fechado_guardioes && (tipo.conta_como_ritual || guarnicaoAtiva);
  const idRitual = formatarIdRitual(evento?.ritual_numero_geral ?? null, evento?.ritual_ano ?? null, evento?.ritual_numero_ano ?? null);
  const [destaque, setDestaque] = useState(evento?.destaque ?? false);
  const [banner, setBanner] = useState(evento?.mostrar_banner ?? true);
  const valorPadrao = informacoes?.valor_contribuicao ?? null;
  const [modoContribuicao, setModoContribuicao] = useState<"padrao" | "proprio" | "franca">(
    evento?.valor_contribuicao === 0 ? "franca" : typeof evento?.valor_contribuicao === "number" ? "proprio" : "padrao",
  );
  const { local: capaLocal, erro: erroCapa, otimizando, escolher, limpar } = useImagem("capa");
  const [removerCapa, setRemoverCapa] = useState(false);
  const [arrastando, setArrastando] = useState(false);
  const capaSalva = evento?.capa_file_id && !removerCapa ? urlImagem(evento.capa_file_id) : null;
  const capaPreview = capaLocal ?? capaSalva;

  const [lightbox, setLightbox] = useState(false);
  const [gerando, setGerando] = useState(false);
  const [erroIA, setErroIA] = useState<string | null>(null);
  const [okIA, setOkIA] = useState(false);

  /** Gera a capa com a OpenAI a partir do título e da descrição digitados e a coloca no campo da capa. */
  const gerarComIA = async (form: HTMLFormElement) => {
    const valor = (nome: string) => (form.elements.namedItem(nome) as HTMLInputElement | null)?.value ?? "";
    setErroIA(null);
    setOkIA(false);
    setGerando(true);
    try {
      const r = await gerarCapaComIA({ eventoId: evento?.$id, titulo: valor("titulo"), descricao: valor("descricao"), tipoId, data: valor("data"), horaInicio: valor("hora_inicio"), numeroGeral: valor("ritual_numero_geral") || String(evento?.ritual_numero_geral ?? ""), enderecoId: endSel, enderecoLivre: valor("endereco_livre") });
      if (!r.ok) {
        setErroIA(r.erro);
        return;
      }
      const bytes = Uint8Array.from(atob(r.base64), (c) => c.charCodeAt(0));
      const arquivo = new File([bytes], r.nome, { type: r.tipo, lastModified: Date.now() });
      setOkIA(true);
      escolherCapa(form.elements.namedItem("capa") as HTMLInputElement, arquivo);
    } catch {
      setErroIA("Não foi possível gerar a imagem agora. Tente de novo.");
    } finally {
      setGerando(false);
    }
  };

  const escolherCapa = (input: HTMLInputElement, f?: File | null) => {
    escolher(input, f);
    if (f) setRemoverCapa(false);
  };

  return (
    <form
      className="evento-form pb-6"
      onSubmit={(e) => {
        // Envia sem limpar o formulário: se der erro, nada do que foi digitado se perde
        e.preventDefault();
        const dados = new FormData(e.currentTarget);
        startTransition(() => acao(dados));
      }}
    >
      {evento?.$id && <input type="hidden" name="id" value={evento.$id} />}
      {estado?.erro && <div className="mb-5"><Aviso>{estado.erro}</Aviso></div>}

      <nav aria-label="Seções da edição" className="evento-form-nav">
        <a href="#evento-dados" aria-current={secaoAtiva === "evento-dados" ? "location" : undefined}><CalendarDays size={15} aria-hidden /> Dados do evento</a>
        <a href="#evento-conteudo" aria-current={secaoAtiva === "evento-conteudo" ? "location" : undefined}><FileText size={15} aria-hidden /> Conteúdo</a>
        <a href="#evento-equipe" aria-current={secaoAtiva === "evento-equipe" ? "location" : undefined}><Users size={15} aria-hidden /> Equipe</a>
        {tipo && (comGuarnicao || (tipo.aberto_publico && !tipo.fechado_guardioes)) && <a href={comGuarnicao ? "#evento-guarnicao" : "#evento-participantes"} aria-current={secaoAtiva === "evento-guarnicao" || secaoAtiva === "evento-participantes" ? "location" : undefined}><Shield size={15} aria-hidden /> Inscrições</a>}
        <a href="#evento-capa" aria-current={secaoAtiva === "evento-capa" ? "location" : undefined}><ImagePlus size={15} aria-hidden /> Capa e divulgação</a>
      </nav>
      <div className="evento-form-corpo">
      <div className="evento-form-grid">
        {/* Coluna principal */}
        <div className="evento-form-principal">
          <Bloco id="evento-dados" titulo="Dados do evento" sub="Título, data e local que aparecem na agenda." icone={CalendarDays}>
            <div className="evento-form-dados">
              <div className="evento-form-campos">
                <div className="evento-form-titulo-campo">
                  <label className="rotulo" htmlFor="titulo">Título do evento</label>
                  <input id="titulo" name="titulo" required maxLength={80} defaultValue={evento?.titulo} className="campo h-11 text-base" placeholder="Ex.: Ritual de Lua Cheia" />
                </div>
                <div className="evento-form-data-hora grid grid-cols-2 gap-4">
                  <div>
                    <label className="rotulo" htmlFor="data">Data</label>
                    <input id="data" name="data" type="date" required defaultValue={evento?.data} className="campo" />
                  </div>
                  <div>
                    <label className="rotulo" htmlFor="hora_inicio">Horário de início</label>
                    <input id="hora_inicio" name="hora_inicio" type="time" required defaultValue={evento?.hora_inicio ?? "19:00"} className="campo" />
                  </div>
                </div>
                <div>
                  <label className="rotulo" htmlFor="endereco_id">Local do encontro</label>
                  <select id="endereco_id" name="endereco_id" value={endSel} onChange={(e) => setEndSel(e.target.value)} className="campo">
                    {enderecos.map((e) => (
                      <option key={e.$id} value={e.$id}>{e.apelido} — {e.endereco}</option>
                    ))}
                    <option value="__livre">Outro endereço…</option>
                  </select>
                  {endSel === "__livre" && (
                    <input aria-label="Endereço completo do encontro" name="endereco_livre" defaultValue={evento?.endereco_livre ?? ""} className="campo mt-2" placeholder="Rua, número, bairro, cidade" autoFocus />
                  )}
                  {!enderecos.length && <p className="ajuda">Dica: cadastre endereços fixos em Configurações.</p>}
                </div>
              </div>
            </div>
          </Bloco>

          <Bloco id="evento-conteudo" titulo="Descrição do encontro" sub="Informações e orientações específicas para a página deste evento." icone={FileText}>
            <div>
              <label className="sr-only" htmlFor="descricao">Descrição e observações</label>
              <EditorDescricao inicial={evento?.descricao ?? ""} />
            </div>
          </Bloco>

          <Bloco id="evento-tipo" titulo="Tipo e temática" sub="Escolha a categoria e os temas que acompanham este encontro." icone={Tags}>
            <div className="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Tipo do evento">
              {tipos.filter((t) => t.ativo || t.$id === tipoId).map((t) => {
                const on = tipoId === t.$id;
                return (
                  <label
                    key={t.$id}
                    className={`evento-form-tipo-opcao relative flex cursor-pointer items-center gap-3 rounded-xl border p-3 transition ${on ? "shadow-sm" : "border-stone-200 hover:border-stone-300 hover:bg-stone-50"}`}
                    style={on ? { borderColor: t.cor, background: `${t.cor}0d`, boxShadow: `0 0 0 3px ${t.cor}1f` } : undefined}
                  >
                    <input type="radio" name="tipo_id" value={t.$id} checked={on} onChange={() => setTipoId(t.$id)} className="sr-only" />
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg" style={{ background: `${t.cor}1a`, color: t.cor }}>
                      <IconeTipo nome={t.icone} size={18} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-stone-900">{t.nome}</span>
                      <span className="block text-xs text-stone-500">{t.conta_como_ritual ? "Conta como ritual" : "Evento"}</span>
                    </span>
                    {on && <span className="grid h-5 w-5 place-items-center rounded-full text-white" style={{ background: t.cor }}><Check size={12} strokeWidth={3} /></span>}
                  </label>
                );
              })}
            </div>
            {tipo?.descricao && (
              <details className="evento-form-texto-padrao">
                <summary>Texto incluído pelo tipo {tipo.nome}<ChevronDown size={15} aria-hidden /></summary>
                <p className="text-sm leading-relaxed whitespace-pre-line">{tipo.descricao}</p>
              </details>
            )}
          {(tags?.length ?? 0) > 0 && (
            <div className="evento-form-tags">
              <h3>Temas do encontro</h3>
              <p className="cartao-sub">Os temas selecionados complementam a descrição pública.</p>
              <div className="flex flex-wrap gap-2">
                {tags!.filter((t) => t.ativo || tagsSel.includes(t.$id)).map((t) => {
                  const on = tagsSel.includes(t.$id);
                  const cor = t.cor || "#57534e";
                  return (
                    <label
                      key={t.$id}
                      className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium transition ${on ? "" : "border-stone-200 text-stone-600 hover:border-stone-300 hover:bg-stone-50"}`}
                      style={on ? { borderColor: cor, background: `${cor}14`, color: cor } : undefined}
                    >
                      <input
                        type="checkbox"
                        name="tags"
                        value={t.$id}
                        checked={on}
                        onChange={(e) => setTagsSel((atual) => (e.target.checked ? [...atual, t.$id] : atual.filter((x) => x !== t.$id)))}
                        className="sr-only"
                      />
                      <IconeTipo nome={t.icone || "hash"} size={14} strokeWidth={on ? 2.6 : 2} />
                      {t.nome}
                      {!t.ativo && <span className="text-xs opacity-70">(inativa)</span>}
                    </label>
                  );
                })}
              </div>
            </div>
          )}
          </Bloco>

          <Bloco id="evento-equipe" titulo="Mestres" sub="Quem conduz o ritual. Toque nos nomes para escolher." icone={Flame}>
            <EscolhaEquipe funcao="mestre" equipe={equipe} inicial={evento?.mestres ?? []} />
          </Bloco>

          {tipo?.fechado_guardioes && (
            <Bloco titulo="Guardiões da reunião" sub="Equipe escalada para esta reunião. Os escolhidos entram como confirmados automaticamente." icone={Shield}>
              <EscolhaEquipe funcao="guardiao" equipe={equipe} inicial={[...new Set([...(evento?.guardioes_escalados_reuniao ?? []), ...(evento?.guardioes ?? [])])]} campo="guardioes_escalados_reuniao" todaEquipe />
            </Bloco>
          )}

          {tipo?.fechado_guardioes && (
            <Bloco titulo="Contribuição da reunião" sub="Quem participar gasta 1 crédito. Mestres e guardiões escalados nesta reunião não são debitados." icone={Ticket}>
              {/* A chave nasce pré-marcada com o padrão do tipo (ligado, se o tipo não definiu) */}
              <label key={tipo.$id} className="flex cursor-pointer items-start gap-3 rounded-xl border border-stone-200 bg-white p-3.5">
                <input type="checkbox" name="exige_contribuicao" defaultChecked={evento?.exige_contribuicao ?? tipo.contribuicao_reuniao ?? true} className="mt-0.5 h-5 w-5 shrink-0 accent-mata-700" />
                <span>
                  <span className="block text-sm font-semibold text-stone-900">Debitar 1 crédito de quem participar</span>
                  <span className="mt-0.5 block text-xs text-stone-500">O débito aparece quando a reunião começa e é quitado com um crédito do participante.</span>
                </span>
              </label>
            </Bloco>
          )}

          {tipo && !tipo.conta_como_ritual && !tipo.fechado_guardioes && (
            <Bloco titulo="Guarnição neste evento" sub="Este tipo não conta como ritual. Ative para os guardiões se candidatarem a este evento pelo app da Guarnição." icone={Shield}>
              <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-stone-200 p-3.5 transition hover:border-stone-300">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-mata-50 text-mata-600"><Shield size={18} /></span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-stone-900">Ativar guarnição</span>
                  <span className="block text-xs text-stone-500">Libera vagas de guardiões e guardiãs e a abertura de candidaturas deste evento.</span>
                </span>
                <input type="checkbox" name="guarnicao_ativa" checked={guarnicaoAtiva} onChange={(e) => setGuarnicaoAtiva(e.target.checked)} className="interruptor mt-1.5" />
              </label>
            </Bloco>
          )}

          {comGuarnicao && (
            <BlocoRecolhivel id="evento-guarnicao" titulo="Guarnição" icone={Shield} sub="Vagas e abertura de candidaturas para a equipe de apoio.">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="rotulo flex items-center gap-1.5" htmlFor="vagas_guardioes"><IconeGenero genero="masculino" size={14} /> Vagas de guardiões</label>
                  <input id="vagas_guardioes" name="vagas_guardioes" type="number" min={0} max={50} defaultValue={evento?.vagas_guardioes ?? 2} className="campo" />
                </div>
                <div>
                  <label className="rotulo flex items-center gap-1.5" htmlFor="vagas_guardias"><IconeGenero genero="feminino" size={14} /> Vagas de guardiãs</label>
                  <input id="vagas_guardias" name="vagas_guardias" type="number" min={0} max={50} defaultValue={evento?.vagas_guardias ?? 2} className="campo" />
                </div>
              </div>
              <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-stone-200 p-3.5 transition hover:border-stone-300">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-mata-50 text-mata-600"><Shield size={18} /></span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-stone-900">Aceitar candidaturas</span>
                  <span className="block text-xs text-stone-500">Desligue para fechar as inscrições deste evento. Quem já está inscrito continua.</span>
                </span>
                <input type="checkbox" name="candidaturas_abertas" defaultChecked={evento?.candidaturas_abertas ?? true} className="interruptor mt-1.5" />
              </label>
              {guarnicao && <div className="border-t border-stone-100 pt-5">{guarnicao}</div>}
            </BlocoRecolhivel>
          )}

          {tipo && tipo.aberto_publico && !tipo.fechado_guardioes && (
            <BlocoRecolhivel
              id="evento-participantes"
              titulo="Participantes"
              icone={Users}
              sub="Capacidade do evento e inscrições pela página pública."
              visivel={
                <div className="max-w-xs">
                  <label className="rotulo" htmlFor="vagas_participantes">Vagas de participantes</label>
                  <input id="vagas_participantes" name="vagas_participantes" type="number" min={0} max={1000} defaultValue={evento?.vagas_participantes ?? 30} className="campo" />
                </div>
              }
            >
              {comGuarnicao ? (
                <p className="text-xs text-stone-500">Segue a mesma configuração de candidaturas do grupo Guarnição acima.</p>
              ) : (
                <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-stone-200 p-3.5 transition hover:border-stone-300">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-mata-50 text-mata-600"><Users size={18} /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-stone-900">Aceitar inscrições</span>
                    <span className="block text-xs text-stone-500">Desligue para fechar as inscrições deste evento. Quem já está inscrito continua.</span>
                  </span>
                  <input type="checkbox" name="candidaturas_abertas" defaultChecked={evento?.candidaturas_abertas ?? true} className="interruptor mt-1.5" />
                </label>
              )}
              {participantes && <div className="border-t border-stone-100 pt-5">{participantes}</div>}
            </BlocoRecolhivel>
          )}
        </div>

        {/* Coluna lateral */}
        <aside className="evento-form-lateral" aria-label="Capa e divulgação">
          <Bloco id="evento-capa" titulo="Capa do evento" sub="A imagem que apresenta o encontro." icone={ImagePlus}>
              <div className="flex flex-col gap-2">
                <span className="sr-only">Imagem de capa</span>
                <label
                  className={`group relative flex aspect-square w-full cursor-pointer flex-col items-center justify-center overflow-hidden rounded-xl border-2 border-dashed transition ${
                    arrastando ? "border-mata-400 bg-mata-50" : capaPreview ? "border-transparent" : "border-stone-200 bg-stone-50 hover:border-mata-300 hover:bg-mata-50/40"
                  }`}
                  onDragOver={(e) => { e.preventDefault(); setArrastando(true); }}
                  onDragLeave={() => setArrastando(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setArrastando(false);
                    const f = e.dataTransfer.files?.[0];
                    if (f?.type.startsWith("image/")) escolherCapa(e.currentTarget.querySelector("input")!, f);
                  }}
                >
                  {capaPreview ? (
                    <>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={capaPreview} alt="Capa do evento" className="absolute inset-0 h-full w-full rounded-xl object-cover" />
                      {/* Ao passar o mouse: ampliar (lightbox) e excluir; clicar no resto da imagem troca */}
                      <span className="absolute inset-0 flex flex-col items-center justify-center gap-3 rounded-xl bg-mata-950/0 text-white opacity-0 transition group-hover:bg-mata-950/55 group-hover:opacity-100 pointer-coarse:bg-mata-950/35 pointer-coarse:opacity-100">
                        <span className="flex gap-3">
                          <button
                            type="button"
                            title="Ver imagem ampliada"
                            aria-label="Ver imagem ampliada"
                            className="grid h-11 w-11 place-items-center rounded-full bg-white/15 ring-1 ring-white/40 backdrop-blur-md transition hover:bg-white/30"
                            onClick={(e) => { e.preventDefault(); e.stopPropagation(); setLightbox(true); }}
                          >
                            <Maximize2 size={18} />
                          </button>
                          <button
                            type="button"
                            title="Excluir imagem"
                            aria-label="Excluir imagem"
                            className="grid h-11 w-11 place-items-center rounded-full bg-white/15 ring-1 ring-white/40 backdrop-blur-md transition hover:bg-red-500/80"
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              const principal = e.currentTarget.closest("label")?.querySelector<HTMLInputElement>("input[type=file]");
                              limpar(principal);
                              if (evento?.capa_file_id) setRemoverCapa(true);
                            }}
                          >
                            <Trash2 size={18} />
                          </button>
                        </span>
                        <span className="text-xs font-medium">Clique ou arraste para trocar</span>
                      </span>
                    </>
                  ) : (
                    <span className="flex h-full w-full flex-col items-center justify-center gap-2 px-4 py-6 text-center">
                      <span className="grid h-11 w-11 place-items-center rounded-xl bg-white text-mata-600 shadow-sm ring-1 ring-stone-200 transition group-hover:scale-105"><ImagePlus size={20} /></span>
                      <span className="text-sm font-medium text-stone-700">Arraste uma imagem ou clique</span>
                      <span className="text-xs text-stone-500">PNG, JPG ou WEBP · formato quadrado · reduzida automaticamente</span>
                    </span>
                  )}
                  <input
                    type="file"
                    name="capa"
                    accept="image/png,image/jpeg,image/webp"
                    className="sr-only"
                    onChange={(e) => escolherCapa(e.currentTarget, e.target.files?.[0])}
                  />
                  <ProgressoIA ativo={gerando} ok={okIA} />
                </label>
                {/* Geração por IA: usa o prompt das Configurações + título e descrição deste evento */}
                <button
                  type="button"
                  disabled={!iaPronta || gerando}
                  onClick={(e) => e.currentTarget.form && gerarComIA(e.currentTarget.form)}
                  className="btn-secundario w-full disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {gerando ? <><Carregando /> Gerando a imagem…</> : <><Sparkles size={16} className="text-mata-600" /> Gerar com IA</>}
                </button>
                {gerando && <p className="text-xs text-stone-500">Se a OpenAI estiver lenta, pode levar um pouco mais. Não feche a página.</p>}
                {!iaPronta && (
                  <p className="text-xs text-stone-500">
                    Para gerar com IA, {podeConfigurar ? <Link href="/admin/configuracoes?secao=chaves" className="font-medium text-mata-700 underline-offset-2 hover:underline">cadastre a chave da OpenAI</Link> : "peça a um admin para cadastrar a chave da OpenAI"} em Configurações.
                  </p>
                )}
                {erroIA && <p className="text-xs text-red-700">{erroIA}</p>}
                {capaLocal && !gerando && !erroIA && <p className="text-xs text-stone-500">A imagem é salva como capa quando você salvar o evento.</p>}
                {otimizando && <p className="text-xs text-stone-500">Otimizando a imagem…</p>}
                {erroCapa && <p className="text-xs text-red-700">{erroCapa}</p>}
                {lightbox && capaPreview && <LightboxCapa src={capaPreview} alt={evento?.titulo ?? "Capa do evento"} onFechar={() => setLightbox(false)} />}
                {removerCapa && <input type="hidden" name="remover_capa" value="on" />}
                {removerCapa && <p className="text-xs text-red-700">A capa atual será removida ao salvar.</p>}
              </div>

          </Bloco>
          <Bloco titulo="Divulgação" sub="Onde este encontro aparece." icone={Megaphone}>
            <label
              className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition ${
                destaque ? "border-ouro-300 bg-gradient-to-br from-ouro-50 to-white ring-2 ring-ouro-200/60" : "border-stone-200 hover:border-stone-300"
              }`}
            >
              <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg transition ${destaque ? "bg-ouro-500 text-white shadow-sm" : "bg-stone-100 text-stone-400"}`}>
                <Star size={18} className={destaque ? "fill-white" : ""} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-stone-900">Evento em destaque</span>
                <span className="block text-xs text-stone-500">Realçado com estrela na agenda.</span>
              </span>
              <input type="checkbox" name="destaque" checked={destaque} onChange={(e) => setDestaque(e.target.checked)} className="interruptor mt-1.5 checked:bg-ouro-500" />
            </label>
            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-stone-200 p-3.5 transition hover:border-stone-300">
              <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg ${banner ? "bg-mata-50 text-mata-600" : "bg-stone-100 text-stone-400"}`}>
                <Megaphone size={18} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-stone-900">Mostrar no banner</span>
                <span className="block text-xs text-stone-500">Entra nos banners de divulgação.</span>
              </span>
              <input type="checkbox" name="mostrar_banner" checked={banner} onChange={(e) => setBanner(e.target.checked)} className="interruptor mt-1.5" />
            </label>
          </Bloco>
          {tipo?.conta_como_ritual && (
            <BlocoRecolhivel id="evento-numeracao" icone={Hash} titulo="Numeração" sub={idRitual || "Gerada automaticamente ao salvar."}>
              <div className="numeracao-atual flex items-center gap-2.5 rounded-xl bg-mata-50 px-3.5 py-2.5 text-sm text-mata-800 ring-1 ring-mata-100">
                <Hash size={16} className="shrink-0" />
                {idRitual ? <span>Numeração atual: <strong className="font-mono">{idRitual}</strong></span> : "O número geral e o do ano serão gerados ao salvar."}
              </div>
              {podeNumerar && evento?.ritual_numero_geral && (
                <div className="grid grid-cols-2 gap-3 sm:gap-4">
                  <div className="min-w-0">
                    <label className="rotulo" htmlFor="rng">Nº geral</label>
                    <input id="rng" name="ritual_numero_geral" type="number" min={1} defaultValue={evento.ritual_numero_geral ?? ""} className="campo" />
                  </div>
                  <div className="min-w-0">
                    <label className="rotulo" htmlFor="rna">Nº no ano {evento.ritual_ano}</label>
                    <input id="rna" name="ritual_numero_ano" type="number" min={1} defaultValue={evento.ritual_numero_ano ?? ""} className="campo" />
                  </div>
                </div>
              )}
              {renumerar}
            </BlocoRecolhivel>
          )}

          {tipo?.conta_como_ritual && (
            <Bloco id="evento-contribuicao" titulo="Contribuição do ritual" sub="Por padrão vale o valor das Configurações. Altere só se este ritual for diferente." icone={Ticket}>
              <input type="hidden" name="contribuicao_modo" value={modoContribuicao} />
              <div role="radiogroup" aria-label="Contribuição do ritual" className="grid gap-2">
                {([
                  ["padrao", "Valor padrão", valorPadrao != null && valorPadrao > 0 ? `R$ ${valorPadrao.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}` : "Ainda não definido"],
                  ["proprio", "Outro valor", "Só para este ritual"],
                  ["franca", "Entrada franca", "Sem contribuição"],
                ] as const).map(([valor, rotulo, nota]) => (
                  <label key={valor} className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 ${modoContribuicao === valor ? "border-mata-600 bg-mata-50" : "border-stone-200 bg-white"}`}>
                    <input type="radio" name="contribuicao_escolha" checked={modoContribuicao === valor} onChange={() => setModoContribuicao(valor)} className="mt-0.5 h-4 w-4 shrink-0 accent-mata-700" />
                    <span><span className="block text-sm font-semibold text-stone-900">{rotulo}</span><span className="mt-0.5 block text-xs text-stone-500">{nota}</span></span>
                  </label>
                ))}
              </div>
              {modoContribuicao === "proprio" && (
                <div className="max-w-xs">
                  <label className="rotulo" htmlFor="valor-contribuicao-evento">Valor da contribuição (R$)</label>
                  <input id="valor-contribuicao-evento" name="valor_contribuicao" inputMode="decimal" defaultValue={evento?.valor_contribuicao ? String(evento.valor_contribuicao).replace(".", ",") : ""} placeholder="150,00" className="campo" />
                </div>
              )}
              {modoContribuicao === "franca" && <p className="text-[13px] text-stone-500">A inscrição não pede contribuição, não usa crédito de pacote nem bônus de aniversário, e a aba Financeiro fica oculta.</p>}
            </Bloco>
          )}

          {tipo?.conta_como_ritual && informacoes && (
            <section className="cartao evento-form-secao evento-form-referencia">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="cartao-titulo">Na página do ritual</h2>
                  <p className="cartao-sub">Textos fixos, iguais em todos os rituais.</p>
                </div>
                {podeConfigurar && (
                  <Link href="/admin/configuracoes?secao=informacoes" className="btn-icone h-8 w-8 shrink-0" title="Editar em Configurações">
                    <SquarePen size={15} />
                  </Link>
                )}
              </div>
              {informacoes.info_rituais?.trim() || informacoes.info_contribuicao?.trim() ? (
                <details className="evento-form-texto-padrao evento-form-referencia-conteudo">
                  <summary>Consultar orientações e contribuição<ChevronDown size={15} aria-hidden /></summary>
                  <div><InfoRitual instituto={informacoes} compacto /></div>
                </details>
              ) : (
                <p className="text-[13px] text-stone-500">Nenhum texto definido ainda{podeConfigurar ? " — preencha em Configurações › Informações." : "."}</p>
              )}
            </section>
          )}
        </aside>
      </div>
      </div>

      {/* Barra de ações fixa */}
      <div className="evento-form-acoes fixed inset-x-0 bottom-0 z-20 border-t border-stone-200/80 bg-white/85 backdrop-blur-md md:left-64 xl:left-72 in-data-[menu=colapsado]:md:left-[4.5rem]!">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-10">
          <p className="evento-form-acoes-contexto hidden text-sm sm:block">
            <span className="block font-semibold">{evento?.$id ? "Edição do evento" : "Novo evento"}</span><span className="block text-xs">As alterações são aplicadas ao salvar.</span>
          </p>
          <div className="flex w-full gap-2 sm:w-auto">
            <Link href={evento ? `/admin/eventos/${evento.$id}` : "/admin/eventos"} className="btn-secundario flex-1 sm:flex-none">Cancelar</Link>
            <button type="submit" className="btn-primario evento-form-salvar flex-1 sm:flex-none sm:px-6" disabled={pendente}>
              {pendente ? <><Carregando /> Salvando…</> : <><Check size={17} /> Salvar evento</>}
            </button>
          </div>
        </div>
      </div>
    </form>
  );
}

/** Imagem ampliada sobre a página. Fecha com Esc, clique fora ou no X. */
function LightboxCapa({ src, alt, onFechar }: { src: string; alt: string; onFechar: () => void }) {
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && onFechar();
    window.addEventListener("keydown", tecla);
    const antes = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", tecla);
      document.body.style.overflow = antes;
    };
  }, [onFechar]);

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="Imagem de capa ampliada" className="fixed inset-0 z-[100] grid place-items-center bg-stone-950/85 p-4 backdrop-blur-sm animate-aparecer" onClick={onFechar}>
      <button type="button" aria-label="Fechar" className="absolute top-4 right-4 grid h-10 w-10 place-items-center rounded-full bg-white/10 text-white ring-1 ring-white/25 transition hover:bg-white/20" onClick={onFechar}>
        <X size={20} />
      </button>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={alt} className="max-h-[88vh] max-w-full rounded-2xl object-contain shadow-2xl ring-1 ring-white/15" onClick={(e) => e.stopPropagation()} />
    </div>,
    document.body,
  );
}

/** Segundos até o anel chegar perto do fim: é o tempo médio que a OpenAI leva para devolver a imagem. */
const SEGUNDOS_IA = 15;

/**
 * Anel de progresso sobre a capa enquanto a IA gera a imagem. Vai a ~92% em 15 s; se a
 * geração demorar mais, segue devagar até 99%. Quando termina, completa os 100% e some.
 */
function ProgressoIA({ ativo, ok }: { ativo: boolean; ok: boolean }) {
  const [visivel, setVisivel] = useState(false);
  const [pct, setPct] = useState(0);

  useEffect(() => {
    if (ativo) {
      const inicio = Date.now();
      setPct(0);
      setVisivel(true);
      const t = setInterval(() => {
        const seg = (Date.now() - inicio) / 1000;
        // suave no começo, quase linear até 15 s; depois só se aproxima de 99%
        const p = seg <= SEGUNDOS_IA ? 92 * (1 - Math.pow(1 - seg / SEGUNDOS_IA, 1.6)) : 92 + 7 * (1 - Math.exp(-(seg - SEGUNDOS_IA) / 20));
        setPct(Math.min(99, p));
      }, 100);
      return () => clearInterval(t);
    }
    if (visivel && !ok) {
      setVisivel(false); // falhou: some na hora, a mensagem de erro aparece abaixo
    } else if (visivel) {
      setPct(100);
      const t = setTimeout(() => setVisivel(false), 650);
      return () => clearTimeout(t);
    }
  }, [ativo]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!visivel) return null;
  const R = 54;
  const C = 2 * Math.PI * R;
  return (
    <div
      role="progressbar"
      aria-label="Gerando a imagem com IA"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(pct)}
      className="absolute inset-0 z-10 flex cursor-default flex-col items-center justify-center gap-3 rounded-xl bg-mata-950/80 text-white backdrop-blur-md animate-aparecer"
      onClick={(e) => { e.preventDefault(); e.stopPropagation(); }}
    >
      <div className="relative grid h-36 w-36 place-items-center">
        {/* brilho girando atrás do anel */}
        <span aria-hidden className="absolute inset-0 animate-spin rounded-full bg-[conic-gradient(from_0deg,transparent_0deg,rgba(214,176,86,0.55)_90deg,transparent_180deg)] opacity-60 blur-md [animation-duration:2.4s]" />
        <svg viewBox="0 0 128 128" className="relative h-full w-full -rotate-90">
          <defs>
            <linearGradient id="anel-ia" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#e8c872" />
              <stop offset="100%" stopColor="#a78bfa" />
            </linearGradient>
          </defs>
          <circle cx="64" cy="64" r={R} fill="none" stroke="rgba(255,255,255,0.14)" strokeWidth="7" />
          <circle
            cx="64"
            cy="64"
            r={R}
            fill="none"
            stroke="url(#anel-ia)"
            strokeWidth="7"
            strokeLinecap="round"
            strokeDasharray={C}
            strokeDashoffset={C * (1 - pct / 100)}
            style={{ transition: "stroke-dashoffset 0.12s linear" }}
          />
        </svg>
        <span className="absolute text-3xl font-semibold tabular-nums">{Math.round(pct)}<span className="text-base font-medium text-white/60">%</span></span>
      </div>
      <p className="flex items-center gap-1.5 text-sm font-medium"><Sparkles size={15} className="text-ouro-300" /> {pct >= 100 ? "Imagem pronta!" : "Criando sua imagem…"}</p>
      <p className="px-6 text-center text-xs text-white/55">Leva cerca de {SEGUNDOS_IA} segundos</p>
    </div>
  );
}
