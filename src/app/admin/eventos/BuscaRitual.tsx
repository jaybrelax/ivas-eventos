"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { CalendarDays, Loader2, Search, X } from "lucide-react";
import { urlImagem } from "@/lib/links";
import { dataCurta } from "@/lib/format";
import { buscarEventosAction, type ResultadoBusca } from "./busca-actions";

/** Campo de busca de rituais e eventos de qualquer mês, pelo título ou pelo número geral. Mostra os resultados numa lista suspensa. */
export function BuscaRitual({ autoFocus = false, onFechar, className = "" }: { autoFocus?: boolean; onFechar?: () => void; className?: string }) {
  const router = useRouter();
  const idLista = useId();
  const caixa = useRef<HTMLDivElement>(null);
  const campo = useRef<HTMLInputElement>(null);
  const [termo, setTermo] = useState("");
  const [resultados, setResultados] = useState<ResultadoBusca[] | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [aberto, setAberto] = useState(false);
  const [marcado, setMarcado] = useState(-1);

  useEffect(() => { if (autoFocus) campo.current?.focus(); }, [autoFocus]);

  // Busca com espera curta entre as teclas; descarta respostas de termos antigos
  useEffect(() => {
    const t = termo.trim();
    if (t.length < 2 && !/^\d+$/.test(t)) { setResultados(null); setCarregando(false); return; }
    let vigente = true;
    setCarregando(true);
    const timer = window.setTimeout(async () => {
      try {
        const r = await buscarEventosAction(t);
        if (vigente) { setResultados(r); setMarcado(r.length ? 0 : -1); setAberto(true); }
      } catch {
        if (vigente) setResultados([]);
      } finally {
        if (vigente) setCarregando(false);
      }
    }, 250);
    return () => { vigente = false; window.clearTimeout(timer); };
  }, [termo]);

  // Clique fora fecha a lista
  useEffect(() => {
    if (!aberto) return;
    const fora = (ev: PointerEvent) => { if (!caixa.current?.contains(ev.target as Node)) setAberto(false); };
    document.addEventListener("pointerdown", fora);
    return () => document.removeEventListener("pointerdown", fora);
  }, [aberto]);

  const limpar = () => {
    setTermo("");
    setResultados(null);
    setMarcado(-1);
    if (onFechar) onFechar();
    else campo.current?.focus();
  };

  const teclas = (ev: React.KeyboardEvent<HTMLInputElement>) => {
    if (ev.key === "Escape") {
      ev.preventDefault();
      if (aberto && resultados) setAberto(false);
      else limpar();
      return;
    }
    if (!resultados?.length) return;
    if (ev.key === "ArrowDown") { ev.preventDefault(); setAberto(true); setMarcado((m) => (m + 1) % resultados.length); }
    else if (ev.key === "ArrowUp") { ev.preventDefault(); setAberto(true); setMarcado((m) => (m <= 0 ? resultados.length - 1 : m - 1)); }
    else if (ev.key === "Enter" && marcado >= 0) { ev.preventDefault(); router.push(`/admin/eventos/${resultados[marcado].id}`); }
  };

  const mostrarLista = aberto && resultados !== null;

  return (
    <div ref={caixa} className={`busca-ritual relative min-w-0 ${className}`}>
      <label className="busca-ritual-campo flex h-10 items-center gap-2 rounded-xl border border-stone-200 bg-white px-3 text-stone-500 transition focus-within:border-mata-600 focus-within:ring-2 focus-within:ring-mata-600/20 lg:h-11">
        {carregando ? <Loader2 size={17} className="shrink-0 animate-spin text-mata-600" aria-hidden /> : <Search size={17} className="shrink-0" aria-hidden />}
        <span className="sr-only">Buscar ritual ou evento</span>
        <input
          ref={campo}
          type="search"
          value={termo}
          onChange={(e) => setTermo(e.target.value)}
          onFocus={() => resultados && setAberto(true)}
          onKeyDown={teclas}
          placeholder="Buscar por título ou n° do ritual"
          autoComplete="off"
          enterKeyHint="search"
          role="combobox"
          aria-expanded={mostrarLista}
          aria-controls={idLista}
          aria-activedescendant={mostrarLista && marcado >= 0 ? `${idLista}-${marcado}` : undefined}
          className="min-w-0 flex-1 bg-transparent text-[15px] text-stone-900 outline-none placeholder:text-stone-400 [&::-webkit-search-cancel-button]:hidden"
        />
        {(termo || onFechar) && (
          <button type="button" onClick={limpar} className="-mr-1 grid size-7 shrink-0 place-items-center rounded-full text-stone-400 transition hover:bg-stone-100 hover:text-stone-700" aria-label={termo ? "Limpar busca" : "Fechar busca"}>
            <X size={16} aria-hidden />
          </button>
        )}
      </label>

      {mostrarLista && (
        <div id={idLista} role="listbox" aria-label="Resultados da busca" className="busca-ritual-lista absolute top-full right-0 left-0 z-40 mt-2 max-h-[min(70vh,28rem)] animate-surgir overflow-y-auto rounded-2xl border border-stone-200 bg-white p-1.5 shadow-elevado lg:min-w-[26rem]">
          {resultados.length === 0 ? (
            <p className="px-3 py-6 text-center text-sm text-stone-500">Nenhum ritual ou evento encontrado.</p>
          ) : resultados.map((r, n) => (
            <Link
              key={r.id}
              id={`${idLista}-${n}`}
              role="option"
              aria-selected={n === marcado}
              href={`/admin/eventos/${r.id}`}
              onMouseEnter={() => setMarcado(n)}
              onClick={() => setAberto(false)}
              data-marcado={n === marcado}
              className="busca-ritual-item flex items-center gap-3 rounded-xl px-2 py-2 transition data-[marcado=true]:bg-stone-100"
            >
              <span className="relative grid size-11 shrink-0 place-items-center overflow-hidden rounded-lg text-white" style={{ background: r.cor ?? "#57534e" }}>
                {r.capa
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={urlImagem(r.capa, 128)} alt="" loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover" />
                  : <CalendarDays size={18} aria-hidden />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-stone-900">{r.titulo}</span>
                <span className="mt-0.5 flex items-center gap-1.5 text-xs text-stone-500">
                  <span className="tabular-nums">{dataCurta(r.data)}</span>
                  {r.tipo && <><span aria-hidden>·</span><span className="truncate">{r.tipo}</span></>}
                </span>
              </span>
              {r.numeroGeral != null && <span className="shrink-0 font-mono text-xs font-bold text-mata-800 tabular-nums">N° {r.numeroAno != null ? `${r.numeroAno}/` : ""}{r.numeroGeral}</span>}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
