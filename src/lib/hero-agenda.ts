import type { Instituto } from "./types";

export type HeroAgenda = {
  selo: string;
  titulo: string;
  descricao: string;
  corTopo: string;
  corMeio: string;
  corBase: string;
  opacidadeGradiente: number;
  fundoDesktopFileId: string | null;
  fundoMobileFileId: string | null;
  /** Imagem externa (https). Usada no lugar do arquivo enviado. */
  fundoDesktopUrl: string | null;
  fundoMobileUrl: string | null;
  /** Agenda pública: mantém os eventos do mês corrente na lista mesmo depois de realizados. */
  mostrarPassadosDoMes: boolean;
};

const HEX = /^#[0-9a-fA-F]{6}$/;
const FILE_ID = /^[A-Za-z0-9._-]{1,64}$/;

/** Aceita só endereços https válidos, até 1000 caracteres. */
export function urlImagemExternaValida(valor: unknown): string | null {
  if (typeof valor !== "string") return null;
  const v = valor.trim();
  if (!v || v.length > 1000) return null;
  try {
    const u = new URL(v);
    return u.protocol === "https:" ? u.toString() : null;
  } catch {
    return null;
  }
}

export function heroAgendaPadrao(nomeCurto = "IVAS"): HeroAgenda {
  return {
    selo: "Programação Oficial",
    titulo: "Rituais & Encontros Sagrados",
    descricao: `Participe de nossos encontros de consagração da Ayahuasca, autoconhecimento e conexão com a espiritualidade divina no ${nomeCurto || "Instituto IVAS"}.`,
    corTopo: "#170d26",
    corMeio: "#251639",
    corBase: "#1c1917",
    opacidadeGradiente: 100,
    fundoDesktopFileId: null,
    fundoMobileFileId: null,
    fundoDesktopUrl: null,
    fundoMobileUrl: null,
    mostrarPassadosDoMes: false,
  };
}

export function lerHeroAgenda(instituto: Instituto): HeroAgenda {
  const padrao = heroAgendaPadrao(instituto.nome_curto);
  if (!instituto.config_hero_agenda) return padrao;
  try {
    const salvo = JSON.parse(instituto.config_hero_agenda) as Partial<HeroAgenda>;
    return {
      selo: typeof salvo.selo === "string" && salvo.selo.trim() ? salvo.selo : padrao.selo,
      titulo: typeof salvo.titulo === "string" && salvo.titulo.trim() ? salvo.titulo : padrao.titulo,
      descricao: typeof salvo.descricao === "string" && salvo.descricao.trim() ? salvo.descricao : padrao.descricao,
      corTopo: typeof salvo.corTopo === "string" && HEX.test(salvo.corTopo) ? salvo.corTopo : padrao.corTopo,
      corMeio: typeof salvo.corMeio === "string" && HEX.test(salvo.corMeio) ? salvo.corMeio : padrao.corMeio,
      corBase: typeof salvo.corBase === "string" && HEX.test(salvo.corBase) ? salvo.corBase : padrao.corBase,
      opacidadeGradiente: typeof salvo.opacidadeGradiente === "number" && Number.isInteger(salvo.opacidadeGradiente) && salvo.opacidadeGradiente >= 0 && salvo.opacidadeGradiente <= 100 ? salvo.opacidadeGradiente : padrao.opacidadeGradiente,
      fundoDesktopFileId: typeof salvo.fundoDesktopFileId === "string" && FILE_ID.test(salvo.fundoDesktopFileId) ? salvo.fundoDesktopFileId : null,
      fundoMobileFileId: typeof salvo.fundoMobileFileId === "string" && FILE_ID.test(salvo.fundoMobileFileId) ? salvo.fundoMobileFileId : null,
      fundoDesktopUrl: urlImagemExternaValida(salvo.fundoDesktopUrl),
      fundoMobileUrl: urlImagemExternaValida(salvo.fundoMobileUrl),
      mostrarPassadosDoMes: salvo.mostrarPassadosDoMes === true,
    };
  } catch {
    return padrao;
  }
}

export function fundoHeroAgenda(hero: HeroAgenda) {
  return `linear-gradient(to bottom, ${hero.corTopo}, ${hero.corMeio}, ${hero.corBase})`;
}

export function sobreposicaoHeroAgenda(hero: HeroAgenda) {
  const opacidade = Math.max(0, Math.min(100, hero.opacidadeGradiente)) / 100;
  const corComOpacidade = (cor: string, alpha: number) => `${cor}${Math.round(alpha * opacidade).toString(16).padStart(2, "0")}`;
  return `linear-gradient(to bottom, ${corComOpacidade(hero.corTopo, 0xC7)}, ${corComOpacidade(hero.corMeio, 0xAD)}, ${corComOpacidade(hero.corBase, 0xE0)})`;
}
