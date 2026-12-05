import { DOSE_MAX_ML } from "@/lib/doses";

// Líquido marrom-escuro: mais claro na superfície, quase preto no fundo do copo
export const LIQUIDO = "linear-gradient(180deg, #8a4b26 0%, #5a2d13 45%, #2a1308 100%)";
const FUSO = "America/Sao_Paulo";

/** Horário (HH:mm, fuso de Brasília) em que a dose foi registrada. */
export const horaDaDose = (iso: string) => new Intl.DateTimeFormat("pt-BR", { timeZone: FUSO, hour: "2-digit", minute: "2-digit" }).format(new Date(iso));

/** O copo: vidro com marcas a cada 10 ml e o líquido marrom subindo conforme os ml. */
export function Copo({ ml, pequeno = false }: { ml: number; pequeno?: boolean }) {
  const pct = (Math.min(DOSE_MAX_ML, Math.max(0, Math.round(Number.isFinite(ml) ? ml : 0))) / DOSE_MAX_ML) * 100;
  return (
    <span
      className={`dose-medidor relative block shrink-0 overflow-hidden border-2 border-stone-300/80 bg-gradient-to-b from-white to-stone-50 ${
        pequeno ? "h-12 w-9 rounded-t-[4px] rounded-b-[10px]" : "h-52 w-32 rounded-t-lg rounded-b-[28px] shadow-inner"
      }`}
      aria-hidden
    >
      {/* Marcas de 10 em 10 ml */}
      {!pequeno && Array.from({ length: DOSE_MAX_ML / 10 - 1 }, (_, i) => (i + 1) * 10).map((m) => (
        <span key={m} className="absolute right-0 z-10 flex items-center gap-1" style={{ bottom: `${(m / DOSE_MAX_ML) * 100}%`, transform: "translateY(50%)" }}>
          <span className={`text-[9px] font-semibold tabular-nums transition-colors ${m <= ml ? "text-amber-100/80" : "text-stone-400"}`}>{m}</span>
          <span className={`h-px w-2.5 transition-colors ${m <= ml ? "bg-amber-100/50" : "bg-stone-400/70"}`} />
        </span>
      ))}
      {/* Líquido */}
      <span
        className="dose-medidor-liquido absolute inset-x-0 bottom-0 transition-[height] duration-300 ease-out motion-reduce:transition-none"
        style={{ height: `${pct}%`, background: LIQUIDO }}
      >
        {pct > 0 && <span className="absolute inset-x-0 top-0 h-1 bg-amber-600/50" />}
      </span>
      {/* Reflexo do vidro */}
      <span className={`dose-medidor-reflexo absolute top-1.5 bottom-2 left-1.5 rounded-full ${pequeno ? "w-1" : "w-2.5"}`} />
    </span>
  );
}
