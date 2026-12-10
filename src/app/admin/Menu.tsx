"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Avatar } from "@/components/Avatar";
import type { Perfil } from "@/lib/config";
import { House, UserRound, BarChart3, CalendarDays, Download, Image as ImageIcon, LayoutGrid, LogOut, Menu as MenuIcone, PanelLeftClose, PanelLeftOpen, Plus, Receipt, Settings, Share, Shield, ShieldUser, Ticket, Users, UsersRound, X } from "lucide-react";
import { useInstalar } from "@/components/useInstalar";
import { SeletorTema } from "@/components/SeletorTema";
import { useDialogo } from "@/components/useDialogo";

const ICONES = { calendar: CalendarDays, plus: Plus, chart: BarChart3, image: ImageIcon, settings: Settings, users: Users, shield: Shield, receipt: Receipt, participantes: UsersRound, ticket: Ticket, equipe: ShieldUser };
/** Cor de cada item no menu mobile (tons claros, legíveis sobre o fundo escuro do sheet). */
const COR_ICONE: Record<keyof typeof ICONES, string> = { calendar: "#f0c566", plus: "#f0c566", participantes: "#7dd3fc", ticket: "#c4a4f5", receipt: "#6ee7b7", shield: "#93b4f8", chart: "#fdba74", image: "#f9a8d4", equipe: "#5eead4", settings: "#cbd5e1", users: "#7dd3fc" };

export type ItemMenu = { href: string; rotulo: string; icone: keyof typeof ICONES; /** contador ao lado (ex.: cadastros pendentes) */ aviso?: number; acaoCriar?: boolean };
export type GrupoMenu = { titulo: string; itens: ItemMenu[] };

type Props = {
  grupos: GrupoMenu[];
  marca: ReactNode;
  usuario: { nome: string; perfil: string; perfilId: Perfil; foto: string | null };
  sair: () => Promise<void>;
};

export function Menu({ grupos, marca, usuario, sair }: Props) {
  const path = usePathname();
  // Eventos e configurações têm navegação própria no mobile.
  const semBarra = path === "/admin/configuracoes" || /^\/admin\/eventos\/(?!novo$)[^/]+(\/editar)?$/.test(path);
  // Créditos tem barra de abas fixa no rodapé: a aba "Menu" some para não ficar por baixo dela.
  const semAba = semBarra || path === "/admin/creditos" || path.startsWith("/admin/creditos/");
  const [aberto, setAberto] = useState(false);
  // Mobile: submenu da conta (avatar no canto direito da barra)
  const [contaAberta, setContaAberta] = useState(false);
  useEffect(() => setContaAberta(false), [path]);
  // Menu lateral fino (só ícones): escolha guardada; sem escolha, fica fino em tablet (< 1024 px)
  const [fino, setFino] = useState(false);
  useEffect(() => { setFino(document.documentElement.dataset.menu === "colapsado"); }, []);
  const alternarFino = () => {
    const novo = !fino;
    setFino(novo);
    if (novo) document.documentElement.dataset.menu = "colapsado"; else delete document.documentElement.dataset.menu;
    try { localStorage.setItem("menu-colapsado", novo ? "1" : "0"); } catch { /* sem armazenamento: vale só nesta visita */ }
  };
  const [dicaIos, setDicaIos] = useState(false);
  const inst = useInstalar();
  useEffect(() => setAberto(false), [path]);
  // Depois de abrir uma vez, o botão do menu volta crescendo do tamanho do X (micro-interação)
  const [jaAbriu, setJaAbriu] = useState(false);
  useEffect(() => { if (aberto) setJaAbriu(true); }, [aberto]);
  const dialogo = useRef<HTMLDivElement>(null);
  useDialogo(dialogo, () => setAberto(false), aberto);
  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 64rem)");
    const fecharNoDesktop = () => { if (desktop.matches) setAberto(false); };
    desktop.addEventListener("change", fecharNoDesktop);
    return () => desktop.removeEventListener("change", fecharNoDesktop);
  }, []);

  const ativo = (href: string) =>
    href === "/admin/eventos" ? path.startsWith("/admin/eventos") : path.startsWith(href);

  const montar = (fino: boolean) => (
    <div className="menu-admin relative flex h-full flex-col overflow-hidden bg-mata-950 text-mata-100">
      {/* brilho decorativo */}
      <div aria-hidden className="pointer-events-none absolute -top-24 -left-16 h-64 w-64 rounded-full bg-ouro-500/15 blur-3xl" />
      <div aria-hidden className="pointer-events-none absolute bottom-0 -right-24 h-72 w-72 rounded-full bg-mata-500/20 blur-3xl" />

      <div className={`relative ${fino ? "flex justify-center px-2 pt-6 pb-5" : "px-5 pt-6 pb-5"}`}>
        {fino ? <div className="h-10 w-10 shrink-0 overflow-hidden [&_img]:!h-10 [&_img]:!w-auto [&_img]:max-w-none [&_p]:hidden">{marca}</div> : marca}
      </div>
      <div className="relative mx-5 h-px bg-gradient-to-r from-transparent via-white/15 to-transparent" />

      <nav className={`relative flex-1 overflow-y-auto py-5 ${fino ? "space-y-3 px-2" : "space-y-6 px-3"}`}>
        {grupos.map((g) => (
          <div key={g.titulo}>
            {fino ? <div className="mx-3 mb-2 h-px bg-white/10" aria-hidden /> : <p className="mb-2 px-3 text-[11px] font-semibold tracking-[0.14em] text-mata-300/70 uppercase">{g.titulo}</p>}
            <div className="space-y-0.5">
              {g.itens.map((i) => {
                const Icone = ICONES[i.icone];
                const on = ativo(i.href);
                if (i.acaoCriar) return (
                  <div key={i.href} className={`relative flex items-center gap-1.5 rounded-xl transition ${fino ? "justify-center px-0.5" : "pr-2"} ${on ? "bg-white/[0.08] shadow-[inset_0_1px_0_rgb(255_255_255/0.06)]" : "hover:bg-white/[0.05]"}`}>
                    {on && <span className="absolute top-2 bottom-2 left-0 w-[3px] rounded-r-full bg-ouro-400" aria-hidden />}
                    <Link href={i.href} aria-current={on ? "page" : undefined} title={fino ? i.rotulo : undefined} aria-label={fino ? i.rotulo : undefined}
                      className={`flex min-h-11 min-w-0 flex-1 items-center rounded-xl text-sm font-medium transition focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ouro-400 ${fino ? "justify-center px-0" : "gap-3 px-3"} ${on ? "text-white" : "text-mata-200/90 hover:text-white"}`}>
                      <Icone size={18} className={on ? "text-ouro-400" : "text-mata-300/80"} aria-hidden />
                      {!fino && i.rotulo}
                    </Link>
                    {!fino && <Link href="/admin/eventos/novo" aria-label="Criar ritual" title="Criar ritual"
                      className="grid h-8 w-12 shrink-0 place-items-center rounded-full border border-white/10 bg-white/[0.06] text-mata-200 transition hover:border-white/20 hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ouro-400">
                      <Plus size={18} aria-hidden />
                    </Link>}
                  </div>
                );
                return (
                  <Link
                    key={i.href}
                    href={i.href}
                    aria-current={on ? "page" : undefined}
                    title={fino ? i.rotulo : undefined}
                    aria-label={fino ? i.rotulo : undefined}
                    className={`group relative flex items-center rounded-xl py-2.5 text-sm font-medium transition ${fino ? "justify-center px-0" : "gap-3 px-3"} ${
                      on ? "bg-white/[0.08] text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.06)]" : "text-mata-200/90 hover:bg-white/[0.05] hover:text-white"
                    }`}
                  >
                    {on && <span className="absolute top-2 bottom-2 left-0 w-[3px] rounded-r-full bg-ouro-400" />}
                    <Icone size={18} className={on ? "text-ouro-400" : "text-mata-300/80 transition group-hover:text-mata-100"} />
                    {!fino && i.rotulo}
                    {!!i.aviso && fino && <span className="absolute top-1.5 right-2 h-2.5 w-2.5 rounded-full bg-ouro-400 ring-2 ring-mata-950" aria-hidden />}
                    {!!i.aviso && !fino && (
                      <span className="ml-auto grid h-5 min-w-5 place-items-center rounded-full bg-ouro-400 px-1.5 text-[11px] font-bold text-mata-950 tabular-nums" title="Cadastros aguardando aprovação">
                        {i.aviso}
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="relative p-3">
        {inst.disponivel && (
          <div className="mb-2">
            <button
              type="button"
              onClick={() => (inst.nativo ? void inst.instalar() : setDicaIos((v) => !v))}
              title={fino ? "Instalar app do painel" : undefined}
              aria-label={fino ? "Instalar app do painel" : undefined}
              className={`flex w-full items-center rounded-xl border border-ouro-400/30 bg-ouro-400/10 py-2.5 text-sm font-medium text-ouro-200 transition hover:bg-ouro-400/20 ${fino ? "justify-center px-0" : "gap-3 px-3"}`}
            >
              <Download size={18} className="text-ouro-400" /> {!fino && "Instalar app do painel"}
            </button>
            {dicaIos && !inst.nativo && !fino && (
              <p className="mt-1.5 px-1 text-xs leading-relaxed text-mata-200/80">
                Toque em <Share size={12} className="mx-0.5 inline -translate-y-px" aria-label="Compartilhar" /> no Safari e depois em <strong>Adicionar à Tela de Início</strong>.
              </p>
            )}
          </div>
        )}
        {/* Recolher / expandir (só no computador e tablet) */}
        <button
          type="button"
          onClick={alternarFino}
          title={fino ? "Expandir menu" : "Recolher menu"}
          aria-label={fino ? "Expandir menu" : "Recolher menu"}
          className={`mb-2 hidden w-full items-center rounded-xl py-2 text-sm font-medium text-mata-300 transition hover:bg-white/[0.06] hover:text-white md:flex ${fino ? "justify-center px-0" : "gap-3 px-3"}`}
        >
          {fino ? <PanelLeftOpen size={18} /> : <><PanelLeftClose size={18} /> Recolher menu</>}
        </button>
        {fino ? (
          <div className="flex flex-col items-center gap-1.5 rounded-2xl border border-white/10 bg-white/[0.04] p-1.5">
            <Link href="/admin/perfil" title={`${usuario.nome} · Meu perfil`} aria-label="Meu perfil" className="rounded-xl p-0.5 transition hover:bg-white/[0.06]">
              <Avatar nome={usuario.nome} foto={usuario.foto} perfil={usuario.perfilId} tamanho={34} className="ring-white/20" />
            </Link>
            <SeletorTema compacto painel />
          </div>
        ) : (
          <div className={`rounded-2xl border p-1.5 transition ${path.startsWith("/admin/perfil") ? "border-ouro-400/40 bg-white/[0.08]" : "border-white/10 bg-white/[0.04]"}`}>
            <div className="flex items-center">
              <Link href="/admin/perfil" className="flex min-w-0 flex-1 items-center gap-3 rounded-xl p-1 transition hover:bg-white/[0.06]" title="Meu perfil">
                <Avatar nome={usuario.nome} foto={usuario.foto} perfil={usuario.perfilId} tamanho={36} className="ring-white/20" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-white">{usuario.nome}</p>
                  <p className="text-xs text-mata-300">{usuario.perfil} · Meu perfil</p>
                </div>
              </Link>
              <SeletorTema compacto painel />
            </div>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop */}
      <aside className={`menu-admin-lateral fixed inset-y-0 left-0 z-30 hidden transition-[width] duration-200 md:block ${fino ? "w-[4.5rem]" : "w-64 xl:w-72"}`}>{montar(fino)}</aside>

      {/* Mobile: barra no topo + gaveta */}
      <div className={`menu-admin sticky top-0 z-30 items-center justify-between gap-2 border-b border-white/10 bg-mata-950 px-3 py-1.5 md:hidden ${semBarra ? "hidden" : "flex"}`}>
        <div className="flex min-w-0 items-center gap-2">
          <button onClick={() => setAberto(true)} className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-mata-100 hover:bg-white/10" aria-label="Abrir menu">
            <MenuIcone size={22} />
          </button>
          <div className="min-w-0 [&_img]:!h-8 [&_p.text-xs]:hidden">{marca}</div>
        </div>
        <div className="relative shrink-0">
          <button
            type="button"
            onClick={() => setContaAberta((v) => !v)}
            aria-label={`Conta de ${usuario.nome}`}
            aria-haspopup="menu"
            aria-expanded={contaAberta}
            className="flex h-10 items-center gap-2.5 rounded-full pl-2 transition active:scale-95"
          >
            <span className="min-w-0 text-right leading-tight">
              <span className="block max-w-[8.5rem] truncate text-sm font-semibold text-white">{usuario.nome.trim().split(" ")[0]}</span>
              <span className="block text-[11px] text-mata-300">{usuario.perfil}</span>
            </span>
            <Avatar nome={usuario.nome} foto={usuario.foto} perfil={usuario.perfilId} tamanho={32} className="admin-header-avatar ring-white/30" />
          </button>
          {contaAberta && (
            <>
              <button type="button" aria-label="Fechar" className="fixed inset-0 z-40 cursor-default" onClick={() => setContaAberta(false)} />
              <div role="menu" className="menu-admin absolute top-full right-0 z-50 mt-1.5 w-60 overflow-hidden rounded-2xl rounded-t-none border border-white/10 bg-mata-950 p-1.5 shadow-2xl">
                <SeletorTema painel inline />
                <div className="mx-1 my-1 h-px bg-white/10" aria-hidden />
                <Link href="/" role="menuitem" className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-mata-100 transition hover:bg-white/[0.06]">
                  <House size={17} className="text-mata-300" /> Homepage
                </Link>
                <Link href="/admin/perfil" role="menuitem" className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-mata-100 transition hover:bg-white/[0.06]">
                  <UserRound size={17} className="text-mata-300" /> Editar perfil
                </Link>
                {grupos.some((g) => g.itens.some((i) => i.href === "/admin/configuracoes")) && (
                  <Link href="/admin/configuracoes" role="menuitem" className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-mata-100 transition hover:bg-white/[0.06]">
                    <Settings size={17} className="text-mata-300" /> Configurações
                  </Link>
                )}
                <form action={sair}>
                  <button type="submit" role="menuitem" className="flex w-full items-center justify-end gap-3 rounded-xl px-3 py-2.5 text-right text-sm font-medium text-mata-100 transition hover:bg-white/[0.06]">
                    <LogOut size={17} className="text-mata-300" /> Sair
                  </button>
                </form>
              </div>
            </>
          )}
        </div>
      </div>
      {/* Mobile: botão circular flutuante (Liquid Glass) que abre o menu */}
      {!semAba && !aberto && (
        <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex justify-center pb-[max(env(safe-area-inset-bottom),0.75rem)] lg:hidden">
          <span aria-hidden className="menu-fade-rodape pointer-events-none absolute inset-x-0 bottom-0 h-40" />
          <button
            type="button"
            onClick={() => setAberto(true)}
            aria-label="Abrir menu"
            aria-haspopup="dialog"
            aria-expanded={false}
            onContextMenu={(e) => e.preventDefault()}
            className={`menu-sem-contexto menu-admin-aba ${jaAbriu ? "menu-admin-aba-crescer" : ""} pointer-events-auto relative mb-3 flex h-[4.5rem] w-[4.5rem] flex-col items-center justify-center gap-0.5 rounded-full transition-transform duration-150 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ouro-400`}
          >
            <LayoutGrid size={25} strokeWidth={2.2} aria-hidden />
            <span className="text-[9px] leading-none font-bold tracking-[0.1em] uppercase">Menu</span>
          </button>
        </div>
      )}
      {/* Mobile: sheet nativo que sobe do rodapé: conta e tema no topo, mosaico abaixo; o X fica no lugar do botão flutuante */}
      {aberto && (
        <div ref={dialogo} tabIndex={-1} className="menu-sem-contexto fixed inset-0 z-50 flex flex-col justify-end lg:hidden" onContextMenu={(e) => e.preventDefault()} role="dialog" aria-modal="true" aria-label="Menu principal">
          <div aria-hidden className="sheet-menu-fundo absolute inset-0 bg-black/45" onClick={() => setAberto(false)} />
          <div className="menu-admin menu-admin-tela sheet-menu relative flex max-h-[88dvh] flex-col rounded-t-[1.75rem] border-t border-white/10 bg-mata-950 text-mata-100 shadow-[0_-12px_40px_-8px_rgb(0_0_0/0.5)]">
          <div className="flex justify-center pt-2.5"><span aria-hidden className="h-1.5 w-10 rounded-full bg-white/25" /></div>
          <div className="flex items-center gap-2 px-4 pt-2.5 pb-1">
            <Link href="/admin/perfil" className="flex min-w-0 flex-1 items-center gap-3 rounded-xl p-1" title="Meu perfil">
              <Avatar nome={usuario.nome} foto={usuario.foto} perfil={usuario.perfilId} tamanho={40} className="ring-white/20" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-white">{usuario.nome}</p>
                <p className="text-xs text-mata-300">{usuario.perfil} · Meu perfil</p>
              </div>
            </Link>
            <SeletorTema compacto painel abaixo rotuloAoLado />
          </div>

          <nav className="relative min-h-0 overflow-y-auto px-4 pt-3 pb-3" aria-label="Navegação do painel">
            <ul className="grid grid-cols-3 gap-2.5">
              {grupos.flatMap((g) => g.itens).map((i, n) => {
                const Icone = ICONES[i.icone];
                const on = ativo(i.href);
                return (
                  <li key={i.href} className="relative animate-surgir motion-reduce:animate-none" style={{ animationDelay: `${40 + n * 30}ms` }}>
                    <Link
                      href={i.href}
                      aria-current={on ? "page" : undefined}
                      className={`menu-admin-card flex aspect-[1/0.86] flex-col items-center justify-center gap-2 rounded-2xl px-2 text-center transition active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ouro-400 ${
                        on ? "bg-white/[0.13]" : "bg-white/[0.04]"
                      }`}
                    >
                      <span className="grid h-11 w-11 place-items-center rounded-xl" style={{ color: COR_ICONE[i.icone], background: on ? `color-mix(in srgb, ${COR_ICONE[i.icone]} 14%, transparent)` : undefined }}>
                        <Icone size={21} aria-hidden />
                      </span>
                      <span className={`text-[13px] leading-tight font-medium ${on ? "text-white" : "text-mata-100"}`}>{i.rotulo}</span>
                    </Link>
                    {!!i.aviso && (
                      <span className="pointer-events-none absolute top-2 right-2 grid h-5 min-w-5 place-items-center rounded-full bg-ouro-400 px-1.5 text-[11px] font-bold text-mata-950 tabular-nums" title="Cadastros aguardando aprovação">{i.aviso}</span>
                    )}
                    {i.acaoCriar && (
                      <Link href="/admin/eventos/novo" aria-label="Criar ritual" title="Criar ritual" className="absolute top-1.5 right-1.5 grid h-8 w-8 place-items-center rounded-full border border-white/10 bg-white/[0.08] text-mata-100 transition active:scale-95">
                        <Plus size={16} aria-hidden />
                      </Link>
                    )}
                  </li>
                );
              })}
            </ul>
          </nav>

          {/* Espaço embaixo para o X flutuante não cobrir o mosaico */}
          <div className="relative space-y-2 px-4 pt-1 pb-[calc(max(env(safe-area-inset-bottom),0.75rem)+4.5rem)]">
            {inst.disponivel && (
              <div>
                <button type="button" onClick={() => (inst.nativo ? void inst.instalar() : setDicaIos((v) => !v))}
                  className="flex w-full items-center justify-center gap-2.5 rounded-2xl border border-ouro-400/30 bg-ouro-400/10 py-3 text-sm font-medium text-ouro-200 transition active:scale-[0.98]">
                  <Download size={18} className="text-ouro-400" /> Instalar app do painel
                </button>
                {dicaIos && !inst.nativo && (
                  <p className="mt-1.5 px-1 text-xs leading-relaxed text-mata-200/80">
                    Toque em <Share size={12} className="mx-0.5 inline -translate-y-px" aria-label="Compartilhar" /> no Safari e depois em <strong>Adicionar à Tela de Início</strong>.
                  </p>
                )}
              </div>
            )}
          </div>
          </div>
          {/* X na mesma posição do botão flutuante do menu */}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex justify-center pb-[max(env(safe-area-inset-bottom),0.75rem)]">
            <button type="button" data-foco-inicial onClick={() => setAberto(false)} aria-label="Fechar menu" className="menu-admin-aba menu-admin-aba-fechar pointer-events-auto relative mb-6 grid h-12 w-12 place-items-center rounded-full transition-transform duration-150 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ouro-400">
              <X size={20} strokeWidth={2} aria-hidden />
            </button>
          </div>
        </div>
      )}
    </>
  );
}
