"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

/** Cadastro (/cadastro e /cadastro/...): sempre Ametista no modo claro. Não vale para /cadastro-guarnicao. */
export const ehRotaCadastro = (caminho: string) => caminho === "/cadastro" || caminho.startsWith("/cadastro/");

/** Rotas do painel usam o tema admin; todas as outras, o tema público. O cadastro fica fixo em Ametista claro. */
export function AplicarTema() {
  const caminho = usePathname();
  useEffect(() => {
    const raiz = document.documentElement;
    const cadastro = ehRotaCadastro(caminho);
    const id = cadastro ? "ametista" : caminho.startsWith("/admin") ? raiz.dataset.temaAdmin : raiz.dataset.temaPublico;
    if (id && raiz.dataset.tema !== id) raiz.dataset.tema = id;
    if (cadastro) raiz.dataset.temaIvas = "claro";
    else if (raiz.dataset.temaIvas) {
      // Saindo do cadastro: volta ao modo escolhido pela pessoa
      let t = "sistema";
      try { t = localStorage.getItem("ivas-tema-eventos") || "sistema"; } catch {}
      const escuro = t === "escuro" || (t === "sistema" && window.matchMedia("(prefers-color-scheme: dark)").matches);
      raiz.dataset.temaIvas = escuro ? "escuro" : "claro";
    }
  }, [caminho]);
  return null;
}
