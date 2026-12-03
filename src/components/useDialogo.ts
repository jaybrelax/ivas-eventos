"use client";

import { useEffect, useEffectEvent, type RefObject } from "react";

const dialogos: HTMLElement[] = [];
let rolagemAnterior = "";

const SELETOR_FOCO = 'a[href], button, input, select, textarea, [tabindex], [contenteditable="true"]';

/** Foco contido e restaurado, Escape e rolagem compartilhada entre diálogos sobrepostos. */
export function useDialogo(ref: RefObject<HTMLElement | null>, fechar: () => void, aberto = true) {
  const dispensar = useEffectEvent(fechar);

  useEffect(() => {
    const dialogo = ref.current;
    if (!aberto || !dialogo) return;
    const origem = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (!dialogos.length) {
      rolagemAnterior = document.body.style.overflow;
      document.body.style.overflow = "hidden";
    }
    dialogos.push(dialogo);

    // A ordem no DOM preserva a prioridade de um diálogo filho, inclusive em portais.
    const noTopo = () => !dialogos.some((outro) => outro !== dialogo &&
      !!(dialogo.compareDocumentPosition(outro) & Node.DOCUMENT_POSITION_FOLLOWING));
    const focaveis = () => Array.from(dialogo.querySelectorAll<HTMLElement>(SELETOR_FOCO))
      .filter((el) => el.tabIndex >= 0 && !el.matches(":disabled, [aria-disabled=true]") &&
        !el.closest("[inert]") && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== "hidden");
    const focarInicio = () => {
      const inicial = dialogo.querySelector<HTMLElement>('[data-foco-inicial]') ?? focaveis()[0] ?? dialogo;
      inicial.focus({ preventScroll: true });
    };
    if (noTopo() && !dialogo.contains(document.activeElement)) focarInicio();

    const tecla = (e: KeyboardEvent) => {
      if (!noTopo()) return;
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopImmediatePropagation();
        dispensar();
      } else if (e.key === "Tab") {
        const itens = focaveis();
        const primeiro = itens[0];
        const ultimo = itens.at(-1);
        if (!primeiro || (e.shiftKey ? document.activeElement === primeiro : document.activeElement === ultimo) || !itens.includes(document.activeElement as HTMLElement)) {
          e.preventDefault();
          (e.shiftKey ? ultimo ?? dialogo : primeiro ?? dialogo).focus({ preventScroll: true });
        }
      }
    };
    const conterFoco = (e: FocusEvent) => {
      if (noTopo() && !dialogo.contains(e.target as Node)) focarInicio();
    };
    document.addEventListener("keydown", tecla, true);
    document.addEventListener("focusin", conterFoco);
    return () => {
      document.removeEventListener("keydown", tecla, true);
      document.removeEventListener("focusin", conterFoco);
      const eraTopo = noTopo();
      dialogos.splice(dialogos.indexOf(dialogo), 1);
      if (!dialogos.length) document.body.style.overflow = rolagemAnterior;
      if (eraTopo && origem?.isConnected) origem.focus({ preventScroll: true });
    };
  }, [aberto, ref]);
}
