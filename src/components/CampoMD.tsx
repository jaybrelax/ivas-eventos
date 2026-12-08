import type { LucideIcon } from "lucide-react";

/**
 * Campo de linha (estilo Material): sem caixa. O ícone fica ao lado do rótulo e o campo tem só uma linha embaixo,
 * que engrossa e ganha a cor de destaque no foco. Use `campo-md` (ou `campo-md-area`) no input, select ou textarea.
 * `topo` é aceito por compatibilidade (o rótulo já fica sempre acima).
 */
export function CampoMD({
  id, rotulo, icone: Icone, obrigatorio = false, children,
}: { id: string; rotulo: string; icone: LucideIcon; obrigatorio?: boolean; topo?: boolean; children: React.ReactNode }) {
  return (
    <div className="campo-md-grupo group">
      <label htmlFor={id} className="flex items-center gap-1.5 text-xs leading-4 font-semibold tracking-wide text-stone-500 transition-colors group-focus-within:text-mata-700">
        <Icone size={15} className="shrink-0" aria-hidden />
        <span>{rotulo}{obrigatorio && <span className="text-red-600"> *</span>}</span>
      </label>
      <div className="campo-md-linha relative mt-1.5 rounded-t-xl border-b border-stone-300 bg-mata-700/[0.06] px-3 transition-[background-color,border-color,box-shadow] duration-200 group-hover:border-stone-400 group-hover:bg-mata-700/[0.09] group-focus-within:bg-white/90 group-focus-within:shadow-[0_8px_18px_-10px_rgb(85_52_127/0.45)]">
        {children}
        {/* Linha de destaque: cresce do centro quando o campo está ativo */}
        <span aria-hidden className="pointer-events-none absolute inset-x-0 -bottom-px h-0.5 rounded-full origin-center scale-x-0 bg-mata-600 transition-transform duration-200 group-focus-within:scale-x-100" />
      </div>
    </div>
  );
}
