"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { CalendarDays, ChevronLeft, ChevronRight, List, Search } from "lucide-react";
import { BuscaRitual } from "./BuscaRitual";

export function NavegacaoMes({ mes, rotulo, anterior, proximo, atual }: { mes: string; rotulo: string; anterior: string; proximo: string; atual: string }) {
  const searchParams = useSearchParams();
  const hrefMes = (valor: string) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set("mes", valor);
    return `/admin/eventos?${params.toString()}`;
  };

  return (
    <div className="flex w-full items-center justify-between gap-2 border-b border-stone-100 pb-2 sm:w-auto sm:shrink-0 sm:justify-center sm:border-0 sm:pb-0">
      <Link href={hrefMes(anterior)} className="btn-icone lg:h-11 lg:w-11" aria-label="Mês anterior"><ChevronLeft size={21} /></Link>
      <span className="min-w-36 text-center text-base font-semibold tracking-tight text-stone-900 capitalize lg:min-w-44 lg:text-[22px]">{rotulo}</span>
      <Link href={hrefMes(proximo)} className="btn-icone lg:h-11 lg:w-11" aria-label="Próximo mês"><ChevronRight size={21} /></Link>
      {mes !== atual && <Link href={hrefMes(atual)} className="btn-secundario h-9 px-3 text-sm lg:h-11 lg:px-4">Hoje</Link>}
    </div>
  );
}

/** Título da agenda e navegação mensal, recolhível em telas pequenas. */
export function AgendaNavegacao({
  titulo,
  rotuloMes,
  contagemMes,
  subtitulo,
  acoes,
  avisos,
  controlesMes,
  filtros,
  vistaInicial,
  lista,
  calendario,
}: {
  titulo: string;
  rotuloMes: string;
  contagemMes: ReactNode;
  subtitulo?: ReactNode;
  acoes?: ReactNode;
  avisos?: ReactNode;
  controlesMes: ReactNode;
  filtros: ReactNode;
  vistaInicial: "lista" | "calendario";
  lista: ReactNode;
  calendario: ReactNode;
}) {
  const [aberto, setAberto] = useState(false);
  // Depois da animação de abrir, o painel deixa de cortar o conteúdo (o menu de Filtros sai para fora do card)
  const [solto, setSolto] = useState(false);
  useEffect(() => {
    if (!aberto) { setSolto(false); return; }
    const t = window.setTimeout(() => setSolto(true), 320);
    return () => window.clearTimeout(t);
  }, [aberto]);
  const [resumoMobileVisivel, setResumoMobileVisivel] = useState(true);
  const [mobile, setMobile] = useState(false);
  const [vista, setVista] = useState(vistaInicial);
  const [buscaMobile, setBuscaMobile] = useState(false);

  useEffect(() => {
    const breakpoint = window.matchMedia("(max-width: 639px)");
    const sincronizar = () => setMobile(breakpoint.matches);
    sincronizar();
    breakpoint.addEventListener("change", sincronizar);
    return () => breakpoint.removeEventListener("change", sincronizar);
  }, []);

  useEffect(() => setVista(vistaInicial), [vistaInicial]);

  useEffect(() => {
    if (!aberto) {
      setResumoMobileVisivel(true);
      return;
    }
    const timer = window.setTimeout(() => setResumoMobileVisivel(false), 100);
    return () => window.clearTimeout(timer);
  }, [aberto]);

  useEffect(() => {
    const sincronizar = () => setVista(new URLSearchParams(window.location.search).get("vista") === "calendario" ? "calendario" : "lista");
    window.addEventListener("popstate", sincronizar);
    return () => window.removeEventListener("popstate", sincronizar);
  }, []);

  const escolherVista = (proxima: "lista" | "calendario") => {
    if (proxima === vista) return;
    const url = new URL(window.location.href);
    url.searchParams.set("vista", proxima);
    window.history.pushState(null, "", url);
    setVista(proxima);
  };

  const controlesOcultos = mobile && !aberto;

  return (
    <>
      <header className="mb-3 flex flex-wrap items-center justify-between gap-2 sm:mb-8 sm:items-end sm:gap-4">
        <div className="min-w-0">
          <h1 className="text-[26px] leading-tight font-semibold tracking-tight text-stone-900 sm:text-[30px]">{titulo}</h1>
          {subtitulo && <p className="mt-1.5 hidden max-w-2xl text-sm text-stone-500 sm:block">{subtitulo}</p>}
        </div>
        <div className="ml-auto flex items-center gap-2">
          <button
            type="button"
            aria-label={aberto ? "Fechar navegação mensal" : "Abrir navegação mensal"}
            aria-expanded={aberto}
            aria-controls="agenda-controles-mensais"
            onClick={() => {
              // Fechar a navegação no celular com o calendário ativo volta para a lista (o seletor some junto)
              if (aberto && vista === "calendario") escolherVista("lista");
              setAberto(!aberto);
            }}
            className="agenda-navegacao-toggle grid size-10 place-items-center rounded-full border-0 bg-mata-700 text-white shadow-sm transition-colors hover:bg-mata-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mata-600 sm:hidden"
          >
            <CalendarDays size={20} aria-hidden />
          </button>
          <button
            type="button"
            aria-label={buscaMobile ? "Fechar busca" : "Buscar ritual"}
            aria-expanded={buscaMobile}
            aria-controls="agenda-busca-mobile"
            onClick={() => setBuscaMobile(!buscaMobile)}
            data-ativo={buscaMobile}
            className="agenda-busca-toggle grid size-10 place-items-center rounded-full border border-stone-200 bg-white text-stone-700 shadow-sm transition-colors hover:bg-stone-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mata-600 data-[ativo=true]:border-mata-700 data-[ativo=true]:bg-mata-700 data-[ativo=true]:text-white sm:hidden"
          >
            <Search size={19} aria-hidden />
          </button>
          {acoes}
        </div>
      </header>
      {buscaMobile && mobile && <div id="agenda-busca-mobile" className="mb-4 animate-surgir sm:hidden"><BuscaRitual autoFocus onFechar={() => setBuscaMobile(false)} /></div>}
      {avisos}
      <div
        id="agenda-controles-mensais"
        aria-hidden={controlesOcultos}
        inert={controlesOcultos}
        className={`grid ${solto ? "overflow-visible" : "overflow-hidden"} sm:overflow-visible transition-[grid-template-rows,opacity,margin] duration-300 ease-[cubic-bezier(0.2,0.7,0.2,1)] motion-reduce:transition-none sm:mb-5 sm:grid-rows-[1fr] sm:opacity-100 ${aberto ? "mb-5 grid-rows-[1fr] opacity-100" : "mb-0 grid-rows-[0fr] opacity-0 sm:mb-5"}`}
      >
        <div className={`min-h-0 ${solto ? "overflow-visible" : "overflow-hidden"} sm:overflow-visible`}>
          {/* Mês à esquerda, busca ocupando o meio e formato + filtros à direita; entre sm e xl a busca desce para uma linha própria */}
          <div className="cartao flex flex-wrap items-center justify-between gap-2 p-2.5 sm:gap-3 sm:p-3 lg:p-3.5 xl:flex-nowrap xl:gap-4">
            {controlesMes}
            <BuscaRitual className="hidden sm:order-last sm:block sm:w-full xl:order-none xl:w-auto xl:max-w-md xl:flex-1" />
            <div className="flex items-center gap-2 sm:ml-auto lg:gap-3 xl:ml-0 max-sm:contents">
              <div className="segmentado lg:text-base lg:[&>button]:h-10 lg:[&>button]:px-4" role="group" aria-label="Formato da agenda">
                <button type="button" data-ativo={vista === "lista"} aria-pressed={vista === "lista"} onClick={() => escolherVista("lista")}><List size={15} aria-hidden /> Lista</button>
                <button type="button" data-ativo={vista === "calendario"} aria-pressed={vista === "calendario"} onClick={() => escolherVista("calendario")}><CalendarDays size={15} aria-hidden /> Calendário</button>
              </div>
              {filtros}
            </div>
          </div>
        </div>
      </div>
      {/* Na lista, mês e total já vêm no cabeçalho da primeira seção; aqui só no calendário */}
      {resumoMobileVisivel && vista === "calendario" && <div className="mb-3 flex items-center justify-between gap-3 sm:hidden">
        <span className="text-sm font-semibold text-stone-700 capitalize">{rotuloMes}</span>
        {contagemMes}
      </div>}
      <div hidden={vista !== "lista"}>{lista}</div>
      <div hidden={vista !== "calendario"}>{calendario}</div>
    </>
  );
}
