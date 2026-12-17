"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Pencil, Settings, SlidersHorizontal } from "lucide-react";

/** Engrenagem do topo da página pública do evento (só para quem edita): abre o menu Gerenciar / Editar. */
export function MenuAdminEvento({ gerenciarHref, editarHref, titulo, className = "" }: { gerenciarHref: string; editarHref: string; titulo: string; className?: string }) {
  const [aberto, setAberto] = useState(false);
  const caixa = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!aberto) return;
    const fora = (e: MouseEvent) => caixa.current && !caixa.current.contains(e.target as Node) && setAberto(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setAberto(false);
    document.addEventListener("mousedown", fora);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", fora);
      document.removeEventListener("keydown", esc);
    };
  }, [aberto]);

  const item = "flex min-h-11 items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-stone-700 transition hover:bg-stone-50 md:min-h-0";

  return (
    <div ref={caixa} className={`relative ${className}`}>
      <button
        type="button"
        onClick={() => setAberto((v) => !v)}
        aria-expanded={aberto}
        aria-haspopup="menu"
        aria-label={`Opções do evento: ${titulo}`}
        title="Gerenciar ou editar"
        className="inline-flex size-10 items-center justify-center rounded-full bg-white/10 text-white ring-1 ring-white/20 backdrop-blur-md transition hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ouro-300"
      >
        <Settings size={18} className={`transition-transform duration-300 ${aberto ? "rotate-90" : ""}`} aria-hidden />
      </button>
      {aberto && (
        <div role="menu" className="menu-usuario-painel absolute top-full right-0 z-30 mt-2 w-48 animate-surgir rounded-2xl border border-stone-200 bg-white p-1.5 shadow-elevado">
          <Link href={gerenciarHref} role="menuitem" onClick={() => setAberto(false)} className={item}>
            <SlidersHorizontal size={16} className="text-stone-400" aria-hidden /> Gerenciar
          </Link>
          <Link href={editarHref} role="menuitem" onClick={() => setAberto(false)} className={item}>
            <Pencil size={16} className="text-stone-400" aria-hidden /> Editar
          </Link>
        </div>
      )}
    </div>
  );
}
