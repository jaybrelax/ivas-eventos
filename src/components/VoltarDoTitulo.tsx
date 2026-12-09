"use client";

import { usePathname } from "next/navigation";
import { BotaoVoltar } from "./BotaoVoltar";

/**
 * Celular: botão circular de voltar à esquerda do título, em toda página do painel (menos o início e a agenda).
 * Sem histórico (página aberta direto), sobe um nível no caminho.
 */
export function VoltarDoTitulo() {
  const caminho = (usePathname() ?? "").replace(/\/$/, "");
  if (!caminho.startsWith("/admin") || caminho === "/admin" || caminho === "/admin/eventos") return null;
  const partes = caminho.split("/").filter(Boolean);
  return <BotaoVoltar fallback={partes.length > 1 ? `/${partes.slice(0, -1).join("/")}` : "/admin"} className="md:hidden" />;
}
