import Link from "next/link";
import { Calendar, LogIn } from "lucide-react";
import type { Instituto } from "@/lib/types";
import { MarcaInstituto } from "@/components/Marca";
import { getUsuario } from "@/lib/auth";
import { sair } from "@/app/login/actions";
import { MenuUsuario } from "./MenuUsuario";
import { SeletorTema } from "@/components/SeletorTema";

const GUARNICAO_URL = (process.env.GUARNICAO_URL ?? "https://guarnicao.virtudes.net.br").replace(/\/+$/, "");

/**
 * `mostrarAgenda`: false na própria agenda (o botão seria redundante lá).
 * `saudacao`: no celular, a logo vira só o símbolo e a saudação da página (ex.: Minha conta / Olá, Jay) sobe para o cabeçalho.
 */
export async function CabecalhoPublico({ instituto, mostrarAgenda = true, saudacao }: { instituto: Instituto; mostrarAgenda?: boolean; saudacao?: { rotulo: string; titulo: string } }) {
  const u = await getUsuario();
  return (
    <header className="superficie-navegacao sticky top-0 z-40 border-b border-stone-200/80 bg-white/90 shadow-2xs backdrop-blur-md transition-colors">
      <div className="mx-auto flex h-18 max-w-6xl items-center justify-between gap-3 px-4 sm:h-24 sm:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-3">
          {/* Marca / Logo colorida sem legenda — 20% menor no mobile */}
          <Link href="/eventos" aria-label={saudacao ? instituto.nome : undefined} className="group flex shrink-0 items-center gap-3 transition-opacity hover:opacity-90">
            {saudacao ? (
              // Só o símbolo: recorte quadrado do início da logo, como no menu recolhido do painel
              <span className="size-10 shrink-0 overflow-hidden sm:hidden [&_img]:!h-10 [&_img]:!w-auto [&_img]:max-w-none"><MarcaInstituto instituto={instituto} altura={40} fundoClaro adaptarTema /></span>
            ) : (
              <span className="sm:hidden"><MarcaInstituto instituto={instituto} altura={45} fundoClaro adaptarTema /></span>
            )}
            <span className="hidden sm:block"><MarcaInstituto instituto={instituto} altura={56} fundoClaro adaptarTema /></span>
          </Link>
          {saudacao && (
            <div aria-hidden className="min-w-0 sm:hidden">
              <p className="text-[10px] leading-none font-semibold tracking-[0.14em] text-ouro-600 uppercase">{saudacao.rotulo}</p>
              <p className="mt-1 truncate text-lg leading-tight font-semibold tracking-tight text-stone-900">{saudacao.titulo}</p>
            </div>
          )}
        </div>

        {/* Logado: avatar com o menu da conta. Visitante: agenda, tema e acesso à conta. */}
        <nav aria-label="Navegação principal" className="flex items-center gap-3 max-sm:[&_a]:min-h-11">
          {u ? (
            <MenuUsuario
              nome={u.nome}
              foto={u.foto}
              sair={sair}
              // Guarnição é outro app (outro domínio); o painel fica para admin e coordenação.
              guarnicaoUrl={u.funcaoRitual === "guardiao" || u.perfil === "coordenador" ? `${GUARNICAO_URL}/guarnicao` : null}
              admin={u.perfil === "admin" || u.perfil === "coordenador"}
              compactoNoCelular={!!saudacao}
            />
          ) : (
            <>
              <SeletorTema compacto />
              {mostrarAgenda && (
              <Link
                href="/eventos"
                aria-label="Agenda de Rituais"
                className="inline-flex items-center gap-2 rounded-xl border border-stone-200/80 bg-stone-50/80 px-3 py-2 text-xs font-semibold text-stone-700 shadow-2xs transition hover:border-mata-300 hover:bg-stone-100 hover:text-mata-800 sm:px-3.5 sm:text-sm"
              >
                <Calendar size={15} className="text-mata-600" />
                <span className="sm:hidden">Agenda</span>
                <span className="hidden sm:inline">Agenda de Rituais</span>
              </Link>
              )}
              <Link
                href="/login"
                className="group inline-flex items-center gap-2 rounded-xl border-[1.5px] border-mata-600 bg-white px-3.5 py-2 text-xs font-bold text-mata-700 shadow-[0_6px_18px_-10px_rgb(85_52_127/0.8)] transition hover:border-mata-700 hover:bg-mata-700 hover:text-white active:scale-[0.98] sm:text-sm"
              >
                <LogIn size={15} className="transition-transform group-hover:translate-x-0.5" /> Entrar
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
