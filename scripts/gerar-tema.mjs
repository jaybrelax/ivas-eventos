// Gera a camada derivada de um tema a partir das regras do tema Ametista em src/app/globals.css.
//
// O Ametista tem centenas de cores roxas fixas (modo escuro, estados, detalhes). Em vez de reescrever
// cada uma à mão, este script copia essas regras para o escopo html[data-tema="<id>"] e remapeia as
// cores roxas para a paleta do tema (fundos escuros → índigo, destaques violeta → teal, textos lilás → creme).
// Os ajustes finos e os tokens ficam no arquivo escrito à mão (src/app/temas/<id>.css), importado depois.
//
// Uso: node scripts/gerar-tema.mjs floresta
// Rode de novo sempre que mudar as cores do Ametista em globals.css.
import { readFileSync, writeFileSync } from "node:fs";
import postcss from "postcss";

const TEMAS = {
  floresta: {
    // Matizes de destino (graus) e saturação máxima de cada família
    noite: { h: 224, s: 0.3 }, // Midnight Indigo / Deep Surface
    acento: { h: 173, s: 0.38 }, // Ritual Teal
    claro: { h: 43, s: 0.4 }, // Sacred Cream
    claroVivo: { h: 168, s: 0.4 }, // teal claro para textos de destaque
  },
};

const id = process.argv[2];
const cfg = TEMAS[id];
if (!cfg) {
  console.error(`Tema desconhecido: ${id}. Opções: ${Object.keys(TEMAS).join(", ")}`);
  process.exit(1);
}

const ESCOPO_AMETISTA = 'html:where(:not([data-tema]), [data-tema="ametista"])';
const ESCOPO_TEMA = `html:where([data-tema="${id}"])`;

function rgbParaHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}

function hslParaRgb(h, s, l) {
  const k = (n) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [f(0), f(8), f(4)].map((v) => Math.round(v * 255));
}

const hex2 = (n) => n.toString(16).padStart(2, "0");

/** Devolve a cor remapeada, ou null se a cor não é da família roxa. */
function remapear(r, g, b) {
  const [h, s, l] = rgbParaHsl(r, g, b);
  if (!(h >= 235 && h <= 335 && s >= 0.06)) return null;
  let alvo;
  if (l < 0.34) alvo = [cfg.noite.h, Math.min(s, cfg.noite.s), l];
  else if (l < 0.68) alvo = s > 0.3 ? [cfg.acento.h, Math.min(s * 0.62, cfg.acento.s), l] : [cfg.noite.h, Math.min(s, 0.16), l];
  else alvo = s > 0.55 ? [cfg.claroVivo.h, Math.min(s * 0.5, cfg.claroVivo.s), l] : [cfg.claro.h, Math.min(s + 0.08, cfg.claro.s), l];
  return hslParaRgb(...alvo);
}

let trocas = 0;
function trocarCores(valor) {
  let v = valor.replace(/#([0-9a-f]{6})\b/gi, (m, h) => {
    const n = remapear(parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16));
    if (!n) return m;
    trocas++;
    return "#" + n.map(hex2).join("");
  });
  v = v.replace(/rgba?\((\d+)[ ,]+(\d+)[ ,]+(\d+)/g, (m, r, g, b) => {
    const n = remapear(+r, +g, +b);
    if (!n) return m;
    trocas++;
    return `${m.startsWith("rgba") ? "rgba" : "rgb"}(${n.join(" ")}`;
  });
  return v;
}

const temRoxo = (valor) => trocarCores(valor) !== valor;

function prefixar(regra) {
  return regra.selectors
    .map((parte) => {
      const p = parte.trim();
      if (p.includes(ESCOPO_AMETISTA)) return p.replaceAll(ESCOPO_AMETISTA, ESCOPO_TEMA);
      if (/^(html|:root)\b/.test(p)) return p.replace(/^(html|:root)/, ESCOPO_TEMA);
      return `${ESCOPO_TEMA} ${p}`;
    })
    .join(",\n");
}

/** Recria a cadeia de @media/@supports/@layer em volta da regra copiada. */
function comPais(regra, copia) {
  let atual = copia;
  for (let pai = regra.parent; pai && pai.type !== "root"; pai = pai.parent) {
    if (pai.type !== "atrule") break;
    if (pai.name === "layer") continue; // a cópia fica fora das camadas para vencer as regras base
    const embrulho = postcss.atRule({ name: pai.name, params: pai.params });
    embrulho.append(atual);
    atual = embrulho;
  }
  return atual;
}

const css = readFileSync("src/app/globals.css", "utf8");
const raiz = postcss.parse(css);
const saida = postcss.root();
let copiadas = 0;

raiz.walkRules((regra) => {
  // Fora: tokens do Tailwind, utilitários, quadros de animação e o app da Guarnição
  for (let pai = regra.parent; pai && pai.type !== "root"; pai = pai.parent) {
    if (pai.type === "atrule" && ["theme", "utility", "keyframes"].includes(pai.name)) return;
    if (pai.type === "atrule" && pai.params.includes("prefers-color-scheme")) return;
  }
  if (/\.tema-(escuro|auto)\b|\.app-guarnicao/.test(regra.selector)) return;

  const doAmetista = regra.selector.includes(ESCOPO_AMETISTA);
  if (doAmetista) {
    // Regra exclusiva do Ametista: copia inteira (não vale para os outros temas)
    const copia = regra.clone({ selector: prefixar(regra) });
    copia.walkDecls((d) => { d.value = trocarCores(d.value); });
    saida.append(comPais(regra, copia));
    copiadas++;
    return;
  }
  // Regra geral: só as declarações com cor roxa, recoloridas no escopo do tema
  const decls = regra.nodes.filter((n) => n.type === "decl" && temRoxo(n.value));
  if (!decls.length) return;
  const copia = postcss.rule({ selector: prefixar(regra) });
  for (const d of decls) copia.append(d.clone({ value: trocarCores(d.value) }));
  saida.append(comPais(regra, copia));
  copiadas++;
});

const cabecalho = `/* ARQUIVO GERADO por scripts/gerar-tema.mjs ${id} — não edite à mão; ajustes vão em ${id}.css. */\n`;
writeFileSync(`src/app/temas/${id}.gerado.css`, cabecalho + saida.toString() + "\n");
console.log(`${id}: ${copiadas} regras, ${trocas} cores remapeadas → src/app/temas/${id}.gerado.css`);
