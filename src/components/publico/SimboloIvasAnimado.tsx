/**
 * Símbolo do IVAS (sol de 7 pontas com espiral) em vetor, animado: uma luz percorre o contorno,
 * a espiral se desenha e o corpo do sol "respira". Usado enquanto a capa do evento carrega.
 * A animação fica em globals.css (.simbolo-ivas-*) e respeita prefers-reduced-motion.
 */

const C = 50;
const PONTAS = 7;

/** Contorno do sol: 7 pontas (raio externo) alternadas com vales (raio interno). */
const ESTRELA = (() => {
  const pts: string[] = [];
  for (let i = 0; i < PONTAS * 2; i++) {
    const r = i % 2 === 0 ? 47 : 31;
    const a = -Math.PI / 2 + (i * Math.PI) / PONTAS;
    pts.push(`${(C + r * Math.cos(a)).toFixed(2)},${(C + r * Math.sin(a)).toFixed(2)}`);
  }
  return `M${pts.join(" L")} Z`;
})();

/** Espiral de Arquimedes do centro para fora (1¾ volta), como a do símbolo. */
const ESPIRAL = (() => {
  const passos = 90;
  const voltas = 1.75;
  const pts: string[] = [];
  for (let i = 0; i <= passos; i++) {
    const t = i / passos;
    const a = Math.PI * 0.15 + t * voltas * Math.PI * 2;
    const r = 2.5 + t * 17;
    pts.push(`${(C + r * Math.cos(a)).toFixed(2)},${(C + r * Math.sin(a)).toFixed(2)}`);
  }
  return `M${pts.join(" L")}`;
})();

export function SimboloIvasAnimado({ tamanho = 96, className = "" }: { tamanho?: number; className?: string }) {
  return (
    <svg viewBox="0 0 100 100" width={tamanho} height={tamanho} className={`simbolo-ivas ${className}`} role="img" aria-label="Carregando imagem">
      <defs>
        <linearGradient id="simbolo-ivas-cor" x1="0.15" y1="0" x2="0.85" y2="1">
          <stop offset="0%" stopColor="#ffb347" />
          <stop offset="45%" stopColor="#f2556f" />
          <stop offset="100%" stopColor="#7b4dff" />
        </linearGradient>
        <filter id="simbolo-ivas-brilho" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="1.6" result="b" />
          <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
      </defs>
      {/* Corpo do sol, translúcido, respirando */}
      <path d={ESTRELA} className="simbolo-ivas-corpo" fill="url(#simbolo-ivas-cor)" />
      {/* Contorno de base, discreto */}
      <path d={ESTRELA} className="simbolo-ivas-base" fill="none" stroke="url(#simbolo-ivas-cor)" strokeWidth="1.2" strokeLinejoin="round" />
      {/* Luz que percorre o contorno */}
      <path d={ESTRELA} pathLength={100} className="simbolo-ivas-luz" fill="none" stroke="url(#simbolo-ivas-cor)" strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round" filter="url(#simbolo-ivas-brilho)" />
      {/* Espiral que se desenha e se recolhe */}
      <path d={ESPIRAL} pathLength={100} className="simbolo-ivas-espiral" fill="none" stroke="#fff" strokeWidth="4.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
