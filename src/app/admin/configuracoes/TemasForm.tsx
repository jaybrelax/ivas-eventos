"use client";

import { useActionState, useState } from "react";
import { Check, LayoutDashboard, Globe } from "lucide-react";
import { salvarTemas } from "./actions";
import { Aviso, BotaoEnviar } from "@/components/ui";
import { TEMAS, resolverTema, type Tema } from "@/lib/temas";

function Miniatura({ tema }: { tema: Tema }) {
  return (
    <span className="flex overflow-hidden rounded-lg ring-1 ring-black/10" aria-hidden>
      {(["claro", "escuro"] as const).map((modo) => {
        const [fundo, superficie, destaque, texto] = tema.previa[modo];
        return (
          <span key={modo} className="flex h-16 flex-1 flex-col justify-between p-2" style={{ background: fundo }}>
            <span className="h-2 w-8 rounded-full" style={{ background: destaque }} />
            <span className="rounded-md p-1.5" style={{ background: superficie }}>
              <span className="block h-1.5 w-10 rounded-full" style={{ background: texto, opacity: 0.7 }} />
              <span className="mt-1 block h-1.5 w-6 rounded-full" style={{ background: texto, opacity: 0.3 }} />
            </span>
          </span>
        );
      })}
    </span>
  );
}

function Seletor({ nome, titulo, sub, Icone, valor, onChange }: { nome: string; titulo: string; sub: string; Icone: typeof Globe; valor: string; onChange: (id: string) => void }) {
  return (
    <fieldset>
      <legend className="rotulo flex items-center gap-1.5"><Icone size={15} className="text-mata-600" aria-hidden /> {titulo}</legend>
      <p className="ajuda mb-3">{sub}</p>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {TEMAS.map((t) => {
          const on = valor === t.id;
          return (
            <label key={t.id} className={`cursor-pointer rounded-xl border p-3 transition focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-mata-600 ${on ? "border-mata-500 bg-mata-50/60 ring-2 ring-mata-200" : "border-stone-200 hover:border-stone-300"}`}>
              <input type="radio" name={nome} value={t.id} checked={on} onChange={() => onChange(t.id)} className="sr-only" />
              <Miniatura tema={t} />
              <span className="mt-3 flex items-center gap-2 text-sm font-semibold text-stone-900">
                {t.nome}
                {on && <Check size={15} className="text-mata-600" aria-hidden />}
              </span>
              <span className="mt-0.5 block text-xs leading-snug text-stone-500">{t.descricao}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

export function TemasForm({ admin: adminInicial, publico: publicoInicial }: { admin: string | null; publico: string | null }) {
  const [estado, acao] = useActionState(salvarTemas, undefined);
  const [admin, setAdmin] = useState(resolverTema(adminInicial).id as string);
  const [publico, setPublico] = useState(resolverTema(publicoInicial).id as string);

  return (
    <form action={acao} className="cartao space-y-8">
      <div>
        <h2 className="cartao-titulo">Tema da interface</h2>
        <p className="cartao-sub">Cada área tem o seu tema. Claro, escuro e automático continuam sendo escolha de cada pessoa em &quot;Aparência&quot;.</p>
      </div>
      {estado?.erro && <Aviso>{estado.erro}</Aviso>}
      {estado?.ok && <Aviso tipo="ok">{estado.ok}</Aviso>}
      <Seletor nome="tema_admin" titulo="Painel administrativo" sub="Visual de quem gerencia rituais, participantes e configurações." Icone={LayoutDashboard} valor={admin} onChange={setAdmin} />
      <Seletor nome="tema_publico" titulo="Área pública" sub="Visual da agenda, das páginas de ritual, do login e da conta do participante." Icone={Globe} valor={publico} onChange={setPublico} />
      <div className="flex justify-end border-t border-stone-100 pt-5">
        <BotaoEnviar>Salvar temas</BotaoEnviar>
      </div>
    </form>
  );
}
