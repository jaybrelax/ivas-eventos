"use client";

import { useEffect } from "react";
import { Smartphone } from "lucide-react";

/**
 * Comportamento de app no celular: sem zoom de pinça (o Safari do iPhone ignora `user-scalable=no`,
 * então o gesto é cancelado aqui) e só em retrato. O bloqueio real da orientação só existe no app
 * instalado (manifesto + `screen.orientation.lock`); no navegador, deitar o celular mostra um aviso.
 * A seleção de texto é bloqueada no CSS (globals.css, telas de toque).
 */
export function BloqueiosMobile() {
  useEffect(() => {
    const cancelar = (e: Event) => e.preventDefault();
    // Pinça no iOS (eventos próprios do Safari)
    document.addEventListener("gesturestart", cancelar, { passive: false });
    document.addEventListener("gesturechange", cancelar, { passive: false });
    // Pinça com dois dedos nos demais navegadores
    const pinca = (e: TouchEvent) => { if (e.touches.length > 1) e.preventDefault(); };
    document.addEventListener("touchmove", pinca, { passive: false });
    // App instalado: trava em retrato (o navegador comum não permite; o erro é esperado e ignorado)
    const orientacao = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
    orientacao?.lock?.("portrait").catch(() => {});
    return () => {
      document.removeEventListener("gesturestart", cancelar);
      document.removeEventListener("gesturechange", cancelar);
      document.removeEventListener("touchmove", pinca);
    };
  }, []);

  return (
    <div className="aviso-orientacao" role="alert" aria-live="assertive">
      <Smartphone size={40} className="aviso-orientacao-icone" aria-hidden />
      <p>Gire o celular para a posição vertical</p>
    </div>
  );
}
