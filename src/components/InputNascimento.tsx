"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CalendarDays, X } from "lucide-react";

const MESES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
/** Altura de cada linha da roda (px) e quantas linhas ficam visíveis. */
const ITEM = 44;
const VISIVEIS = 5;
const ANO_MIN = 1920;

const pad = (n: number) => String(n).padStart(2, "0");
/** Hoje no fuso do aparelho (AAAA-MM-DD). */
const hojeLocal = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
/** Dias do mês (mês de 1 a 12). */
const diasNoMes = (mes: number, ano: number) => new Date(ano, mes, 0).getDate();

function isoParaTexto(iso?: string | null) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso ?? "");
  return m ? `${m[3]}/${m[2]}/${m[1]}` : "";
}

/** Digita só números e as barras entram sozinhas: dd/mm/aaaa. */
function mascarar(v: string) {
  const d = v.replace(/\D/g, "").slice(0, 8);
  return [d.slice(0, 2), d.slice(2, 4), d.slice(4)].filter(Boolean).join("/");
}

/** dd/mm/aaaa → AAAA-MM-DD, só se for uma data real, de 1900 em diante e não futura. */
function textoParaIso(t: string): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(t);
  if (!m) return null;
  const [dia, mes, ano] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (ano < 1900 || mes < 1 || mes > 12 || dia < 1 || dia > diasNoMes(mes, ano)) return null;
  const iso = `${m[3]}-${m[2]}-${m[1]}`;
  return iso <= hojeLocal() ? iso : null;
}

function idade(iso: string) {
  const [a, m, d] = iso.split("-").map(Number);
  const h = new Date();
  return h.getFullYear() - a - (h.getMonth() + 1 < m || (h.getMonth() + 1 === m && h.getDate() < d) ? 1 : 0);
}

/**
 * Data de nascimento fácil no celular: digita dd/mm/aaaa no teclado numérico (as barras entram sozinhas)
 * ou toca no calendário para girar as rodas de dia, mês e ano. Envia AAAA-MM-DD no campo `name`.
 * `compacto`: sem a idade ao lado (para campos em linha).
 */
export function InputNascimento({
  id, name = "data_nascimento", defaultValue, className = "campo", compacto = false, autoFocus,
}: { id?: string; name?: string; defaultValue?: string | null; className?: string; compacto?: boolean; autoFocus?: boolean }) {
  const [texto, setTexto] = useState(isoParaTexto(defaultValue));
  const [aberto, setAberto] = useState(false);
  const iso = textoParaIso(texto);
  const invalido = texto.length === 10 && !iso;
  const anos = iso ? idade(iso) : null;

  return (
    <div className="relative w-full">
      <input
        id={id}
        type="text"
        inputMode="numeric"
        autoComplete="bday"
        enterKeyHint="next"
        placeholder="dd/mm/aaaa"
        maxLength={10}
        autoFocus={autoFocus}
        value={texto}
        onChange={(e) => setTexto(mascarar(e.target.value))}
        aria-invalid={invalido || undefined}
        data-campo-de={name}
        className={`${className} tabular-nums`}
        style={{ paddingRight: compacto ? "2.5rem" : "6.75rem" }}
      />
      {/* Valor enviado: a data no formato do banco. Incompleta ou inválida, vai como digitada e o servidor recusa. */}
      <input type="hidden" name={name} value={iso ?? texto} />
      <div className="absolute inset-y-0 right-1 flex items-center gap-1">
        {!compacto && (invalido
          ? <span className="text-xs font-medium text-red-600">Inválida</span>
          : anos !== null && <span className="text-xs text-stone-500 tabular-nums">{anos} anos</span>)}
        <button
          type="button"
          onClick={() => setAberto(true)}
          aria-label="Escolher a data de nascimento"
          aria-haspopup="dialog"
          className="grid size-9 place-items-center rounded-lg text-stone-500 transition hover:bg-stone-900/5 hover:text-stone-800 focus-visible:outline-2 focus-visible:outline-mata-600"
        >
          <CalendarDays size={18} aria-hidden />
        </button>
      </div>
      {aberto && (
        <SeletorRodas
          valor={iso}
          aoConfirmar={(novo) => { setTexto(isoParaTexto(novo)); setAberto(false); }}
          aoFechar={() => setAberto(false)}
        />
      )}
    </div>
  );
}

/** Folha de baixo (no celular) com três rodas: dia, mês e ano. */
function SeletorRodas({ valor, aoConfirmar, aoFechar }: { valor: string | null; aoConfirmar: (iso: string) => void; aoFechar: () => void }) {
  const anoAtual = new Date().getFullYear();
  const [a0, m0, d0] = valor ? valor.split("-").map(Number) : [anoAtual - 30, 1, 1];
  const [ano, setAno] = useState(a0);
  const [mes, setMes] = useState(m0);
  const [diaEscolhido, setDia] = useState(d0);
  const dia = Math.min(diaEscolhido, diasNoMes(mes, ano));

  const dias = useMemo(() => Array.from({ length: diasNoMes(mes, ano) }, (_, i) => ({ v: i + 1, t: pad(i + 1) })), [mes, ano]);
  const meses = useMemo(() => MESES.map((t, i) => ({ v: i + 1, t })), []);
  const anos = useMemo(() => Array.from({ length: anoAtual - ANO_MIN + 1 }, (_, i) => ({ v: anoAtual - i, t: String(anoAtual - i) })), [anoAtual]);

  useEffect(() => {
    // Esc fecha só esta folha (não o modal que estiver por baixo)
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopImmediatePropagation(); aoFechar(); } };
    window.addEventListener("keydown", esc, true);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", esc, true); document.body.style.overflow = overflow; };
  }, [aoFechar]);

  const confirmar = () => {
    const iso = `${ano}-${pad(mes)}-${pad(dia)}`;
    aoConfirmar(iso > hojeLocal() ? hojeLocal() : iso);
  };
  const resumo = `${dia} de ${MESES[mes - 1].toLowerCase()} de ${ano}`;
  const anosResumo = idade(`${ano}-${pad(mes)}-${pad(dia)}`);

  return createPortal(
    <div
      className="fixed inset-0 z-[90] flex items-end justify-center sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-label="Data de nascimento"
      onClick={(e) => e.stopPropagation()}
    >
      <button type="button" aria-label="Fechar" tabIndex={-1} className="absolute inset-0 bg-black/45 backdrop-blur-[2px]" onClick={aoFechar} />
      <div className="relative w-full max-w-sm animate-surgir rounded-t-3xl bg-white px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-elevado sm:rounded-3xl sm:pb-4">
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-stone-200 sm:hidden" aria-hidden />
        <div className="mb-3 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-medium text-stone-500">Data de nascimento</p>
            <p className="truncate text-lg font-semibold tracking-tight text-stone-900" aria-live="polite">{resumo}</p>
            <p className="text-xs text-stone-500 tabular-nums">{anosResumo >= 0 ? `${anosResumo} ${anosResumo === 1 ? "ano" : "anos"}` : ""}</p>
          </div>
          <button type="button" onClick={aoFechar} aria-label="Fechar" className="grid size-9 shrink-0 place-items-center rounded-full text-stone-500 hover:bg-stone-900/5">
            <X size={18} aria-hidden />
          </button>
        </div>

        <div className="relative grid grid-cols-[1fr_1.7fr_1.2fr] gap-1">
          {/* Faixa da linha escolhida, atrás das rodas */}
          <div className="pointer-events-none absolute inset-x-0 top-1/2 h-11 -translate-y-1/2 rounded-xl bg-stone-900/[0.06] ring-1 ring-stone-900/10" aria-hidden />
          <Roda rotulo="Dia" itens={dias} valor={dia} aoMudar={setDia} />
          <Roda rotulo="Mês" itens={meses} valor={mes} aoMudar={setMes} />
          <Roda rotulo="Ano" itens={anos} valor={ano} aoMudar={setAno} />
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2">
          <button type="button" onClick={aoFechar} className="btn-secundario h-12">Cancelar</button>
          <button type="button" onClick={confirmar} className="btn-primario h-12">Confirmar</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** Uma roda que gira com o dedo (scroll com encaixe); setas do teclado também funcionam. */
function Roda({ rotulo, itens, valor, aoMudar }: { rotulo: string; itens: { v: number; t: string }[]; valor: number; aoMudar: (v: number) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const espera = useRef<number | undefined>(undefined);
  const idx = Math.max(0, itens.findIndex((i) => i.v === valor));
  const [atual, setAtual] = useState(idx);
  const folga = ((VISIVEIS - 1) / 2) * ITEM;

  // Posiciona a roda no valor (ao abrir e quando o valor muda por fora, ex.: dia 31 → 30)
  useLayoutEffect(() => {
    const el = ref.current;
    if (el && Math.round(el.scrollTop / ITEM) !== idx) el.scrollTop = idx * ITEM;
    setAtual(idx);
  }, [idx, itens.length]);

  const limitar = (i: number) => Math.min(itens.length - 1, Math.max(0, i));
  const aoRolar = () => {
    const el = ref.current;
    if (!el) return;
    const i = limitar(Math.round(el.scrollTop / ITEM));
    if (i !== atual) setAtual(i);
    window.clearTimeout(espera.current);
    espera.current = window.setTimeout(() => { const f = limitar(Math.round((ref.current?.scrollTop ?? 0) / ITEM)); aoMudar(itens[f].v); }, 90);
  };
  const irPara = (i: number) => ref.current?.scrollTo({ top: limitar(i) * ITEM, behavior: "smooth" });

  return (
    <div
      ref={ref}
      role="listbox"
      tabIndex={0}
      aria-label={rotulo}
      aria-activedescendant={`roda-${rotulo}-${itens[atual]?.v}`}
      onScroll={aoRolar}
      onKeyDown={(e) => {
        if (e.key === "ArrowDown") { e.preventDefault(); irPara(atual + 1); }
        if (e.key === "ArrowUp") { e.preventDefault(); irPara(atual - 1); }
      }}
      className="relative snap-y snap-mandatory overflow-y-auto overscroll-contain rounded-xl outline-none [scrollbar-width:none] focus-visible:ring-2 focus-visible:ring-mata-500 [&::-webkit-scrollbar]:hidden"
      style={{
        height: ITEM * VISIVEIS,
        scrollbarWidth: "none",
        paddingBlock: folga,
        maskImage: "linear-gradient(transparent, #000 32%, #000 68%, transparent)",
        WebkitMaskImage: "linear-gradient(transparent, #000 32%, #000 68%, transparent)",
      }}
    >
      {itens.map((item, i) => (
        <div
          key={item.v}
          id={`roda-${rotulo}-${item.v}`}
          role="option"
          aria-selected={i === atual}
          onClick={() => irPara(i)}
          className={`grid h-11 cursor-pointer snap-center place-items-center truncate px-1 text-center tabular-nums transition-[color,font-size] ${
            i === atual ? "text-lg font-semibold text-stone-900" : "text-base text-stone-400"
          }`}
        >
          {item.t}
        </div>
      ))}
    </div>
  );
}
