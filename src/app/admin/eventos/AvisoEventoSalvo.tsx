"use client";

import { useEffect, useState } from "react";
import { Aviso } from "@/components/ui";

export function AvisoEventoSalvo() {
  const [visivel, setVisivel] = useState(true);

  useEffect(() => {
    const temporizador = window.setTimeout(() => setVisivel(false), 3000);
    return () => window.clearTimeout(temporizador);
  }, []);

  if (!visivel) return null;
  return <div className="mb-5"><Aviso tipo="ok">Evento salvo com sucesso.</Aviso></div>;
}
