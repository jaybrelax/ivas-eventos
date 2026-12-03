"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

/** Rotas do painel usam o tema admin; todas as outras, o tema público. */
export function AplicarTema() {
  const caminho = usePathname();
  useEffect(() => {
    const raiz = document.documentElement;
    const id = caminho.startsWith("/admin") ? raiz.dataset.temaAdmin : raiz.dataset.temaPublico;
    if (id && raiz.dataset.tema !== id) raiz.dataset.tema = id;
  }, [caminho]);
  return null;
}
