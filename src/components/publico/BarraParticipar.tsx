"use client";

import { useEffect, useState, type ComponentProps, type ReactNode } from "react";
import { BotaoParticipar } from "./BotaoParticipar";

/** Rolagem (px) a partir da qual a barra aparece: antes disso o botão do topo ainda está à vista. */
const A_PARTIR_DE = 400;

/**
 * Barra fixa de "Participar" no celular. Surge após 400 px com o botão disponível de imediato.
 */
export function BarraParticipar({
  titulo,
  quando,
  participar,
  botao,
}: {
  titulo: string;
  quando: string;
  participar?: ComponentProps<typeof BotaoParticipar>;
  botao?: ReactNode;
}) {
  const [visivel, setVisivel] = useState(false);

  useEffect(() => {
    const ver = () => setVisivel(window.scrollY > A_PARTIR_DE);
    ver();
    window.addEventListener("scroll", ver, { passive: true });
    return () => window.removeEventListener("scroll", ver);
  }, []);

  const opacidade = visivel ? "opacity-100" : "opacity-0";

  return (
    <div
      aria-hidden={!visivel}
      inert={!visivel}
      className={`barra-participar fixed inset-x-0 bottom-0 z-30 border-t border-white/10 bg-mata-950/92 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-10px_30px_-12px_rgba(0,0,0,0.6)] backdrop-blur-xl transition-transform duration-200 ease-out sm:hidden ${
        visivel ? "translate-y-0" : "pointer-events-none translate-y-full"
      }`}
    >
      <div className="flex items-center gap-3">
        <div className={`min-w-0 flex-1 transition-opacity duration-200 ease-out ${opacidade}`}>
          <p className="truncate text-sm font-semibold text-white">{titulo}</p>
          <p className="text-xs text-white/60 first-letter:uppercase">{quando}</p>
        </div>
        <div
          className={`transition-opacity duration-200 ease-out ${opacidade}`}
        >
          {botao ?? (participar && <BotaoParticipar {...participar} variante="sticky" />)}
        </div>
      </div>
    </div>
  );
}
