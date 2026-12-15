"use server";

import { exigir } from "@/lib/auth";
import { getDadosInstituto, listarEventos } from "@/lib/data";

export type ResultadoBusca = {
  id: string;
  titulo: string;
  data: string;
  hora: string;
  numeroGeral: number | null;
  numeroAno: number | null;
  capa: string | null;
  tipo: string | null;
  cor: string | null;
};

const normalizar = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

/** Busca eventos de qualquer mês pelo título ou pelo número geral do ritual (ex.: "537", "N° 537", "aniversariantes"). */
export async function buscarEventosAction(termo: string): Promise<ResultadoBusca[]> {
  await exigir();
  const t = normalizar(String(termo ?? "").slice(0, 80));
  if (t.length < 2 && !/^\d+$/.test(t)) return [];
  const numero = t.replace(/^(n[°ºo.]?\s*|ritual\s*)/, "").match(/^\d+$/)?.[0];
  const palavras = t.split(/\s+/).filter(Boolean);

  const [eventos, { tipos }] = await Promise.all([listarEventos(), getDadosInstituto()]);
  const tipoPorId = new Map(tipos.map((x) => [x.$id, x]));

  const pontuados = eventos.flatMap((e) => {
    const titulo = normalizar(e.titulo ?? "");
    const geral = e.ritual_numero_geral != null ? String(e.ritual_numero_geral) : "";
    let pontos = 0;
    if (numero && geral === numero) pontos = 100;
    else if (numero && geral.startsWith(numero)) pontos = 60;
    if (palavras.every((p) => titulo.includes(p))) pontos = Math.max(pontos, titulo.startsWith(t) ? 50 : 40);
    return pontos ? [{ e, pontos }] : [];
  });

  pontuados.sort((a, b) => b.pontos - a.pontos || b.e.data.localeCompare(a.e.data));
  return pontuados.slice(0, 12).map(({ e }) => {
    const tipo = tipoPorId.get(e.tipo_id);
    return {
      id: e.$id,
      titulo: e.titulo,
      data: e.data,
      hora: e.hora_inicio,
      numeroGeral: e.ritual_numero_geral ?? null,
      numeroAno: e.ritual_numero_ano ?? null,
      capa: e.capa_file_id ?? null,
      tipo: tipo?.nome ?? null,
      cor: tipo?.cor ?? null,
    };
  });
}
