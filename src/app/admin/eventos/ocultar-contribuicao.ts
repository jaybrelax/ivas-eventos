"use client";

import { useCallback, useSyncExternalStore } from "react";

/**
 * Preferência local "Ocultar contribuição" da lista de presença: esconde as tags de contribuição que não são
 * pendentes. Vale por ritual, só neste aparelho (localStorage) e some sozinha depois de 24 horas.
 */
const DURACAO_MS = 24 * 60 * 60 * 1000;
const EVENTO_MUDOU = "ivas-ocultar-contribuicao";
const chave = (eventoId: string) => `ocultar-contribuicao-${eventoId}`;

function ler(eventoId: string): boolean {
  try {
    const salvo = JSON.parse(localStorage.getItem(chave(eventoId)) ?? "null") as { ate?: number } | null;
    if (!salvo?.ate) return false;
    if (Date.now() > salvo.ate) { localStorage.removeItem(chave(eventoId)); return false; }
    return true;
  } catch { return false; }
}

export function useOcultarContribuicao(eventoId: string | undefined) {
  const assinar = useCallback((aviso: () => void) => {
    window.addEventListener(EVENTO_MUDOU, aviso);
    window.addEventListener("storage", aviso);
    return () => { window.removeEventListener(EVENTO_MUDOU, aviso); window.removeEventListener("storage", aviso); };
  }, []);
  const ocultar = useSyncExternalStore(assinar, () => (eventoId ? ler(eventoId) : false), () => false);
  const alternar = useCallback(() => {
    if (!eventoId) return;
    try {
      if (ler(eventoId)) localStorage.removeItem(chave(eventoId));
      else localStorage.setItem(chave(eventoId), JSON.stringify({ ate: Date.now() + DURACAO_MS }));
    } catch { /* sem localStorage: a preferência não é guardada */ }
    window.dispatchEvent(new Event(EVENTO_MUDOU));
  }, [eventoId]);
  return { ocultar, alternar };
}
