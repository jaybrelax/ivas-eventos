/**
 * Temas da interface. Cada tema é uma "pele" completa (paleta, fontes, sombras, componentes),
 * com versão clara e escura. O painel administrativo e a área pública escolhem o seu de forma
 * independente em Configurações › Tema da interface.
 *
 * Para criar um tema novo: acrescente-o em TEMAS e escreva src/app/temas/<id>.css
 * com o escopo html[data-tema="<id>"] (ver temas/_modelo.css).
 */
export type TemaId = "ametista" | "floresta";

export type Tema = {
  id: TemaId;
  nome: string;
  descricao: string;
  /** Cores da miniatura na tela de escolha: fundo, superfície, destaque e texto, no claro e no escuro. */
  previa: { claro: [string, string, string, string]; escuro: [string, string, string, string] };
  /** Cor da barra do navegador/PWA (admin e público). */
  themeColor: { admin: string; publico: string };
};

export const TEMAS: readonly Tema[] = [
  {
    id: "ametista",
    nome: "Ametista",
    descricao: "Roxo profundo com detalhes em ouro. A identidade clássica do Instituto.",
    previa: {
      claro: ["#f6f6f3", "#ffffff", "#55347f", "#292524"],
      escuro: ["#15121b", "#211c29", "#d6b45e", "#f5f2fb"],
    },
    themeColor: { admin: "#1a0b2e", publico: "#3f014d" },
  },
  {
    id: "floresta",
    nome: "Floresta Sagrada",
    descricao: "Noite índigo, teal ritual e ouro solar sobre marfim. Títulos em serifa.",
    previa: {
      claro: ["#f5f0e6", "#fffdf8", "#3f8078", "#1c2233"],
      escuro: ["#111523", "#1c2233", "#d6b15e", "#e8dfc7"],
    },
    themeColor: { admin: "#111523", publico: "#1a3238" },
  },
];

/** Tema usado quando nada foi escolhido. Para um tema novo virar o padrão, troque aqui. */
export const TEMA_PADRAO: TemaId = "ametista";

export function temaValido(valor: unknown): TemaId | null {
  return TEMAS.find((t) => t.id === valor)?.id ?? null;
}

export function resolverTema(valor: unknown): Tema {
  return TEMAS.find((t) => t.id === valor) ?? TEMAS.find((t) => t.id === TEMA_PADRAO)!;
}
