"use client";

import { usePathname, useRouter } from "next/navigation";
import { ChevronLeft } from "lucide-react";

/**
 * Celular: link "Voltar" no topo de toda página do painel (menos o início), para ir à página anterior.
 * Sem histórico (página aberta direto, ex.: pelo app instalado), sobe um nível no caminho.
 */
export function VoltarMobile() {
  const caminho = usePathname();
  const router = useRouter();
  if (caminho === "/admin" || caminho === "/admin/") return null;
  // Gestão do ritual (e a edição dele) já têm o próprio "Voltar" no cabeçalho: não duplica
  if (/^\/admin\/eventos\/[^/]+(\/editar)?\/?$/.test(caminho) && !/^\/admin\/eventos\/(novo)\/?$/.test(caminho)) return null;

  // Páginas com o botão circular de voltar ao lado do título (ficha do participante): não duplica
  if (/^\/admin\/participantes\/[^/]+\/?$/.test(caminho)) return null;

  const voltar = () => {
    if (window.history.length > 1) { router.back(); return; }
    const partes = caminho.split("/").filter(Boolean);
    router.push(partes.length > 1 ? `/${partes.slice(0, -1).join("/")}` : "/admin");
  };

  return (
    <button
      type="button"
      onClick={voltar}
      className="-ml-1 mb-2 inline-flex h-10 items-center gap-1 rounded-full pr-3 pl-1.5 text-sm font-medium text-stone-600 transition-colors hover:bg-stone-900/5 active:bg-stone-900/10 md:hidden"
    >
      <ChevronLeft size={18} aria-hidden /> Voltar
    </button>
  );
}
