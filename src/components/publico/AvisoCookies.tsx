"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Cookie } from "lucide-react";

const CHAVE = "ivas-cookies-ok";
const ATRASO_MS = 7000;
/** O cabeçalho fixo cobre o começo da tela: o topo da página conta como fora da visão quando termina sob ele. */
const ALTURA_CABECALHO = 96;

/** Aviso de cookies no site público: aparece até a pessoa tocar em "Ok, entendi" (lembrado neste navegador). */
export function AvisoCookies() {
  const [aceito, setAceito] = useState(true);
  const [passouTempo, setPassouTempo] = useState(false);
  const [foraDoTopo, setForaDoTopo] = useState(false);

  // O aviso só entra depois de 7 s na página...
  useEffect(() => {
    let jaAceitou = false;
    try {
      jaAceitou = localStorage.getItem(CHAVE) === "1";
    } catch {}
    if (jaAceitou) return;
    setAceito(false);
    const t = window.setTimeout(() => setPassouTempo(true), ATRASO_MS);
    return () => window.clearTimeout(t);
  }, []);

  // ...e, na página do evento, só quando o topo (fundo desfocado) já saiu da visão ao rolar para baixo.
  useEffect(() => {
    if (aceito) return;
    const atualizar = () => {
      const topo = document.querySelector(".hero-evento");
      setForaDoTopo(!topo || topo.getBoundingClientRect().bottom <= ALTURA_CABECALHO);
    };
    atualizar();
    window.addEventListener("scroll", atualizar, { passive: true });
    window.addEventListener("resize", atualizar);
    return () => {
      window.removeEventListener("scroll", atualizar);
      window.removeEventListener("resize", atualizar);
    };
  }, [aceito]);

  const visivel = !aceito && passouTempo && foraDoTopo;
  if (!visivel) return null;

  const aceitar = () => {
    setAceito(true);
    try {
      localStorage.setItem(CHAVE, "1");
    } catch {}
  };

  return (
    <div
      role="dialog"
      aria-label="Aviso de cookies"
      className="aviso-cookies fixed inset-x-3 bottom-3 z-40 mx-auto flex max-w-2xl aviso-cookies-entrada flex-col gap-3 rounded-2xl border border-white/20 bg-mata-950/45 p-4 text-white shadow-elevado backdrop-blur-md backdrop-saturate-150 sm:flex-row sm:items-center sm:gap-4 sm:p-5"
    >
      {/* Ícone e texto lado a lado também no celular; o botão vai embaixo */}
      <div className="flex flex-1 items-start gap-3 sm:items-center sm:gap-4">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-ouro-400/15 text-ouro-300 ring-1 ring-ouro-400/25 sm:h-11 sm:w-11">
        <Cookie size={20} />
      </span>
      <p className="flex-1 text-sm leading-relaxed text-white/75">
        Usamos cookies essenciais para manter seu login e fazer o site funcionar. Saiba mais na nossa{" "}
        <Link href="/privacidade" className="font-semibold text-white underline decoration-white/40 underline-offset-2 hover:decoration-white">
          Política de Privacidade
        </Link>
        .
      </p>
      </div>
      <button
        type="button"
        onClick={aceitar}
        className="botao-cookies inline-flex h-11 shrink-0 items-center justify-center rounded-xl px-6 text-sm font-bold shadow-md transition active:scale-[0.98]"
      >
        Ok, entendi
      </button>
    </div>
  );
}
