import { TipografiaPublica } from "@/components/publico/TipografiaPublica";
import { srcsetImagem, urlImagem, urlPublicaEvento } from "@/lib/links";
import type { Metadata } from "next";
import Link from "next/link";
import { Fragment } from "react";
import {
  ArrowRight,
  Calendar,
  CalendarDays,
  Clock,
  Compass,
  Flame,
  MapPin,
  Star,
} from "lucide-react";
import { getDadosInstituto, listarEventos } from "@/lib/data";
import { dataCurta, hoje, partesData } from "@/lib/format";
import { IconeTipo } from "@/components/IconeTipo";
import { CabecalhoPublico } from "@/components/publico/CabecalhoPublico";
import { RodapePublico } from "@/components/publico/RodapePublico";
import { fundoHeroAgenda, lerHeroAgenda, sobreposicaoHeroAgenda } from "@/lib/hero-agenda";
import { RolagemInfinita } from "@/components/publico/RolagemInfinita";

// Filtros do topo: pílulas de vidro; a ativa fica branca e o número vira um selo
const FILTRO = "inline-flex h-10 items-center gap-2 rounded-full pr-1.5 pl-4 text-[13px] font-semibold transition duration-200 active:scale-[0.97]";
const FILTRO_ATIVO = "filtro-agenda-ativo bg-white text-mata-900 shadow-[0_10px_28px_-10px_rgb(255_255_255/0.6)]";
const FILTRO_INATIVO = "bg-white/[0.07] text-white/85 ring-1 ring-white/15 ring-inset backdrop-blur-md hover:bg-white/[0.14] hover:text-white hover:ring-white/30";
const CONTADOR = "grid h-7 min-w-7 place-items-center rounded-full px-2 text-[11px] font-bold tabular-nums";
const CONTADOR_ATIVO = "bg-mata-700 text-white";
const CONTADOR_INATIVO = "bg-white/10 text-white/80";

/** Quantos eventos a agenda mostra de cada vez (carrega mais ao rolar). */
const POR_PAGINA = 12;

export async function generateMetadata(): Promise<Metadata> {
  const { instituto } = await getDadosInstituto();
  const titulo = "Agenda de Rituais e Encontros — Instituto IVAS";
  const desc = "Programação de rituais, encontros espirituais e cerimônias do Instituto das Virtudes da Ayahuasca e do Sol.";
  const imagem = instituto.logo_file_id ? `/api/og/${instituto.logo_file_id}?logo=1` : null;
  return {
    title: titulo,
    description: desc,
    alternates: { canonical: "/eventos" },
    openGraph: {
      title: titulo,
      description: desc,
      url: "/eventos",
      siteName: instituto.nome,
      locale: "pt_BR",
      type: "website",
      ...(imagem ? { images: [{ url: imagem, width: 1200, height: 630, type: "image/jpeg", alt: instituto.nome }] } : {}),
    },
    twitter: { card: imagem ? "summary_large_image" : "summary", title: titulo, description: desc, ...(imagem ? { images: [imagem] } : {}) },
  };
}

type Props = {
  searchParams: Promise<{ tipo?: string }>;
};

export default async function AgendaPublica({ searchParams }: Props) {
  const sp = await searchParams;
  const tipoFiltro = sp.tipo;

  const dataHoje = hoje();
  // Busca desde o primeiro dia do mês; o que já passou só fica se a preferência da agenda mandar
  const [{ tipos, tags, enderecos, telefones, redes, instituto }, eventosDoMes] = await Promise.all([
    getDadosInstituto(),
    listarEventos({ inicio: `${dataHoje.slice(0, 7)}-01` }),
  ]);
  const hero = lerHeroAgenda(instituto);
  const eventosFuturos = hero.mostrarPassadosDoMes ? eventosDoMes : eventosDoMes.filter((e) => e.data >= dataHoje);

  const tipoPorId = new Map(tipos.map((t) => [t.$id, t]));
  const endPorId = new Map(enderecos.map((e) => [e.$id, e]));

  const eventosFiltrados = tipoFiltro
    ? eventosFuturos.filter((e) => e.tipo_id === tipoFiltro)
    : eventosFuturos;

  // Cada evento sabe se abre um mês novo (título do mês, só no celular)
  const itens = eventosFiltrados.map((e, i) => {
    const anterior = eventosFiltrados[i - 1];
    const p = partesData(e.data);
    return { e, i, mes: anterior?.data.slice(0, 7) !== e.data.slice(0, 7) ? `${p.mesNome} ${p.ano}` : null };
  });

  // Fundo do topo: URL externa vence o arquivo enviado
  const fundo = (url: string | null, fileId: string | null, larguras: number[], maior: number) =>
    url ? { src: url, srcset: url } : fileId ? { src: urlImagem(fileId, maior), srcset: srcsetImagem(fileId, larguras) } : null;
  const fundoDesktop = fundo(hero.fundoDesktopUrl, hero.fundoDesktopFileId, [960, 1600], 1600);
  const fundoMobile = fundo(hero.fundoMobileUrl, hero.fundoMobileFileId, [640, 960], 960);

  return (
    <div className="agenda-publica-pagina min-h-screen bg-stone-100 text-stone-900 selection:bg-ouro-200 selection:text-mata-950">
      <TipografiaPublica instituto={instituto} />
      <CabecalhoPublico instituto={instituto} mostrarAgenda={false} />

      {/* Hero da Agenda */}
      <section className="relative overflow-hidden py-12 text-white sm:py-16" style={{ background: fundoHeroAgenda(hero) }}>
        {(fundoDesktop || fundoMobile) && (
          <>
            <picture aria-hidden="true" className="absolute inset-0">
              <source media="(max-width: 639px)" srcSet={(fundoMobile ?? fundoDesktop)!.srcset} sizes="100vw" />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={(fundoDesktop ?? fundoMobile)!.src} alt="" fetchPriority="high" className="h-full w-full object-cover" />
            </picture>
            <div aria-hidden className="pointer-events-none absolute inset-0" style={{ background: sobreposicaoHeroAgenda(hero) }} />
          </>
        )}
        <div
          aria-hidden
          className="pointer-events-none absolute -top-24 left-1/2 -z-0 h-80 w-full -translate-x-1/2 rounded-full bg-gradient-to-tr from-ouro-500/20 via-mata-500/25 to-purple-600/10 blur-3xl"
        />

        <div className="relative z-10 mx-auto max-w-6xl px-4 text-center sm:px-6 lg:px-8">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-ouro-400/30 bg-ouro-400/10 px-3.5 py-1 text-xs font-semibold text-ouro-300">
            <Clock size={13} />
            {hero.selo}
          </span>

          <h1 className="mt-4 font-display text-3xl font-bold tracking-tight text-white sm:text-5xl lg:text-6xl">
            {hero.titulo}
          </h1>

          <p className="hero-agenda-descricao mx-auto mt-4 max-w-2xl text-sm leading-relaxed text-stone-300 sm:text-base">
            {hero.descricao}
          </p>

          {/* Filtros por Tipo de Encontro */}
          <div className="mt-8 flex flex-wrap items-center justify-center gap-2">
            <Link
              href="/eventos"
              className={`${FILTRO} ${!tipoFiltro ? FILTRO_ATIVO : FILTRO_INATIVO}`}
            >
              <CalendarDays size={14} className="shrink-0" />
              Todos os encontros
              <span className={`${CONTADOR} ${!tipoFiltro ? CONTADOR_ATIVO : CONTADOR_INATIVO}`}>{eventosFuturos.length}</span>
            </Link>

            {tipos.map((t) => {
              const cont = eventosFuturos.filter((e) => e.tipo_id === t.$id).length;
              if (cont === 0) return null;
              const ativo = tipoFiltro === t.$id;

              return (
                <Link
                  key={t.$id}
                  href={`/eventos?tipo=${t.$id}`}
                  className={`${FILTRO} ${ativo ? FILTRO_ATIVO : FILTRO_INATIVO}`}
                >
                  <IconeTipo nome={t.icone} size={14} className="shrink-0" />
                  {t.nome}
                  <span className={`${CONTADOR} ${ativo ? CONTADOR_ATIVO : CONTADOR_INATIVO}`}>{cont}</span>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      {/* Grid de Eventos */}
      <main className="agenda-publica-conteudo mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
        {eventosFiltrados.length === 0 ? (
          <div className="cartao py-16 text-center">
            <p className="font-display text-xl font-bold text-stone-900">Nenhum encontro agendado no momento</p>
            <p className="mt-2 text-sm text-stone-500">
              Novas datas de rituais e encontros são publicadas periodicamente. Acompanhe também nosso WhatsApp e redes sociais!
            </p>
          </div>
        ) : (
          <RolagemInfinita
            key={tipoFiltro ?? "todos"}
            porVez={POR_PAGINA}
            className="grid min-w-0 grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-8 lg:grid-cols-3"
            itens={itens.map(({ e, i, mes }) => {
              const tipo = tipoPorId.get(e.tipo_id);
              const end = endPorId.get(e.endereco_id ?? "");
              const d = partesData(e.data);
              // Sem tema (ou "A definir"), o card mostra o nome padrão
              const tituloCard = !e.titulo?.trim() || /^a definir$/i.test(e.titulo.trim()) ? "Ritual da Ayahuasca" : e.titulo;

              const local = end ? end.apelido : e.endereco_livre || "Londrina - PR";
              // No celular, só os 3 primeiros ficam em card grande; os demais usam o card compacto
              const compacto = i >= 3;
              const realizado = e.data < dataHoje;

              return (
                <Fragment key={e.$id}>
                {/* Título do mês: só no celular; no desktop a grade segue contínua */}
                {mes && (
                  <h2 className="col-span-full mt-6 mb-1 flex items-center gap-3 font-display text-xl font-bold text-mata-900 capitalize first:mt-0 sm:hidden">
                    {mes}
                    <span aria-hidden className="h-px flex-1 bg-gradient-to-r from-ouro-300/80 to-transparent" />
                  </h2>
                )}
                {compacto && (
                  <Link
                    href={urlPublicaEvento(e, tipo)}
                    className={`group flex items-center gap-3.5 rounded-2xl border bg-white p-2.5 pr-3 shadow-cartao transition active:scale-[0.99] sm:hidden ${e.destaque ? "border-ouro-300/70" : "border-stone-200/90"}`}
                  >
                    <div className="relative size-24 shrink-0 overflow-hidden rounded-xl bg-mata-950">
                      {e.capa_file_id ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={urlImagem(e.capa_file_id, 320)}
                          width={96}
                          height={96}
                          loading="lazy"
                          decoding="async"
                          alt={tituloCard}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="grid h-full w-full place-items-center bg-gradient-to-br from-mata-900 via-mata-800 to-mata-950">
                          {tipo ? <IconeTipo nome={tipo.icone} size={26} className="text-ouro-200/90" /> : <Flame size={26} className="text-ouro-200/90" />}
                        </div>
                      )}
                      {e.destaque && (
                        <span className="absolute top-1.5 left-1.5 grid size-5 place-items-center rounded-full bg-ouro-400 text-mata-950 shadow">
                          <Star size={11} className="fill-mata-950" aria-label="Destaque" />
                        </span>
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-1.5 text-[13px] font-semibold text-mata-700">
                        <Calendar size={14} className="shrink-0" />
                        <span className="truncate capitalize">{d.diaSemana.split("-")[0]}, {d.dia} {d.mesCurto.toLowerCase()}</span>
                        <span aria-hidden>•</span>
                        <Clock size={14} className="shrink-0" />
                        <span>{e.hora_inicio}</span>
                        {realizado && <span className="rounded-full bg-stone-100 px-1.5 py-0.5 text-[10px] font-semibold text-stone-500">Realizado</span>}
                      </p>
                      <h3 className="mt-1 line-clamp-2 font-display text-[15px] leading-snug font-bold text-stone-900">{tituloCard}</h3>
                      <p className="mt-1 flex items-center gap-1 text-xs text-stone-500">
                        <MapPin size={12} className="shrink-0 text-[#ee4b2b]" />
                        <span className="truncate">{local}</span>
                      </p>
                    </div>

                    <span aria-label="Mais informações" className="grid size-9 shrink-0 place-items-center rounded-full border border-stone-200 bg-stone-50 text-stone-600 transition group-active:border-ouro-300 group-active:text-ouro-800">
                      <ArrowRight size={16} />
                    </span>
                  </Link>
                )}
                <Link
                  href={urlPublicaEvento(e, tipo)}
                  className={`agenda-evento-publico group ${compacto ? "hidden sm:flex" : "mb-3 flex sm:mb-0"} w-full min-w-0 flex-col overflow-hidden rounded-3xl border bg-white shadow-cartao ${e.destaque ? "border-ouro-300/70" : "border-stone-200/90"} transition-all duration-300 hover:-translate-y-1.5 hover:border-ouro-300 hover:shadow-elevado`}
                >
                  {/* Capa com proporção destacada */}
                  <div className="relative aspect-square w-full overflow-hidden bg-mata-950">
                    {e.capa_file_id ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={urlImagem(e.capa_file_id, 640)}
                        srcSet={srcsetImagem(e.capa_file_id)}
                        sizes="(min-width: 1024px) 400px, (min-width: 640px) 50vw, 100vw"
                        width={640}
                        height={640}
                        loading={i < 3 ? "eager" : "lazy"}
                        decoding="async"
                        alt={tituloCard}
                        className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-mata-900 via-mata-800 to-mata-950 p-6 text-center">
                        <span className="font-display text-xl font-bold text-ouro-200/90">
                          {tituloCard}
                        </span>
                      </div>
                    )}

                    {/* Sombra suave embaixo para o tipo do evento ficar legível sobre qualquer capa */}
                    <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-2/5 bg-gradient-to-t from-black/55 via-black/15 to-transparent" />

                    {/* Data em vidro fosco, sem contorno: dia, mês (3 letras) e ano, no canto superior esquerdo */}
                    <time
                      dateTime={e.data}
                      className="absolute top-3.5 left-3.5 flex min-w-[3.4rem] flex-col items-center overflow-hidden rounded-[0.4rem] rounded-tl-[1.15rem] bg-gradient-to-b from-white/30 via-white/15 to-black/20 px-3 py-2 text-center text-white shadow-[0_12px_32px_-8px_rgb(0_0_0/0.5)] backdrop-blur-sm backdrop-saturate-[1.8]"
                    >
                      {/* Reflexo de luz suave no topo */}
                      <span aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/25 to-transparent" />
                      <span className="relative font-sans text-[1.85rem] leading-[0.95] font-black tracking-tight tabular-nums [text-shadow:0_2px_12px_rgb(0_0_0/0.55)]">{d.dia}</span>
                      <span className="relative mt-0.5 text-[0.7rem] leading-none font-bold tracking-[0.24em] [text-shadow:0_1px_6px_rgb(0_0_0/0.55)]">{d.mesCurto}</span>
                      <span className="relative mt-0.5 text-[0.6rem] leading-none font-medium tracking-[0.16em] text-white/75 tabular-nums [text-shadow:0_1px_4px_rgb(0_0_0/0.5)]">{d.ano}</span>
                    </time>

                    {/* Tipo do evento, no canto inferior esquerdo */}
                    {tipo && (
                      <span className="absolute bottom-3.5 left-3.5 inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5 text-xs font-semibold text-white ring-1 ring-white/35 ring-inset backdrop-blur-md backdrop-saturate-150 [text-shadow:0_1px_2px_rgb(0_0_0/0.35)]">
                        <IconeTipo nome={tipo.icone} size={13} strokeWidth={2.4} className="drop-shadow-[0_1px_1px_rgb(0_0_0/0.3)]" />
                        {tipo.nome}
                        {tipo.conta_como_ritual && e.ritual_numero_geral ? ` N° ${e.ritual_numero_geral}` : ""}
                      </span>
                    )}

                    {/* Evento já realizado (preferência da agenda): selo discreto no canto inferior direito */}
                    {realizado && (
                      <span className="absolute right-3.5 bottom-3.5 inline-flex items-center rounded-full bg-black/45 px-3 py-1.5 text-xs font-semibold text-white ring-1 ring-white/25 ring-inset backdrop-blur-md">
                        Realizado
                      </span>
                    )}

                    {/* Destaque: marcador de página pendurado no topo da capa */}
                    {e.destaque && (
                      <span
                        title="Evento em destaque"
                        className="absolute top-0 right-5 flex h-[3.4rem] w-9 items-start justify-center bg-gradient-to-b from-ouro-300 via-ouro-400 to-ouro-600 pt-2.5 text-mata-950 shadow-[0_6px_14px_-4px_rgb(0_0_0/0.55)] [clip-path:polygon(0_0,100%_0,100%_100%,50%_78%,0_100%)]"
                      >
                        <Star size={15} className="fill-mata-950" aria-label="Destaque" />
                      </span>
                    )}
                  </div>

                  {/* Conteúdo */}
                  <div className={`flex min-w-0 flex-1 flex-col justify-between p-4 sm:p-6 ${e.destaque ? "fundo-card-destaque bg-gradient-to-b from-ouro-50/90 via-white to-white" : ""}`}>
                    <div>
                      {/* Data e Hora */}
                      <div className="mb-2.5 flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 text-[11px] font-semibold text-mata-700 sm:gap-2 sm:text-xs">
                        <Calendar size={14} className="shrink-0" />
                        <span className="min-w-0 truncate capitalize">{d.diaSemana}, {d.dia} de {d.mesNome}</span>
                        <span aria-hidden>•</span>
                        <Clock size={14} className="shrink-0" />
                        <span className="shrink-0">{e.hora_inicio}</span>
                      </div>

                      {/* Título */}
                      <h3 className="agenda-evento-publico-titulo line-clamp-2 font-display text-lg font-bold text-stone-900 transition group-hover:text-mata-700 sm:text-xl">
                        {tituloCard}
                      </h3>
                    </div>

                    {/* Rodapé do Card com Local e Botão */}
                    <div className="mt-6 flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t border-stone-100 pt-4 text-xs">
                      <span className="inline-flex items-center gap-1.5 text-stone-500 min-w-0 truncate">
                        <svg width={14} height={14} viewBox="0 0 24 24" aria-hidden className="shrink-0 text-[#ee4b2b]">
                          <path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0" fill="currentColor" />
                          <circle cx="12" cy="10" r="3" fill="#fff" />
                        </svg>
                        <span className="truncate">{local}</span>
                      </span>

                      {/* Botão sutil: contorno fino que ganha cor quando o cartão recebe o mouse */}
                      <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-stone-200 bg-stone-50/70 px-3 py-1.5 font-semibold text-stone-700 transition group-hover:border-ouro-300 group-hover:bg-ouro-50 group-hover:text-ouro-800">
                        Mais informações <ArrowRight size={13} className="transition group-hover:translate-x-0.5" />
                      </span>
                    </div>
                  </div>
                </Link>
                </Fragment>
              );
            })}
          />
        )}

      </main>

      <RodapePublico
        instituto={instituto}
        enderecos={enderecos}
        telefones={telefones}
        redes={redes}
      />
    </div>
  );
}
