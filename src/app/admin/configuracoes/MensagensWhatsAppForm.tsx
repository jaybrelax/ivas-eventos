"use client";

import { useActionState, useRef, useState, useTransition } from "react";
import { ChevronDown, Loader2, MousePointerClick, RotateCcw, Send, Zap } from "lucide-react";
import { salvarMensagensWhatsApp, testarModeloWhatsApp } from "./actions";
import { EXEMPLO_MODELO, GATILHOS, LIMITE_TEXTO_MODELO, preencherModelo, type ModelosWhatsApp } from "@/lib/whatsapp-modelos";
import { Aviso, BotaoEnviar } from "@/components/ui";

/** Painel das mensagens automáticas: cada gatilho com liga/desliga, texto, variáveis, prévia e teste. */
export function MensagensWhatsAppForm({ inicial, envioAtivo }: { inicial: ModelosWhatsApp; envioAtivo: boolean }) {
  const [estado, acao] = useActionState(salvarMensagensWhatsApp, undefined);
  return (
    <form action={acao} className="cartao space-y-5">
      <div>
        <h2 className="cartao-titulo flex items-center gap-2"><Zap size={18} className="text-ouro-600" /> Mensagens automáticas</h2>
        <p className="cartao-sub">Escolha quais avisos o app manda pelo WhatsApp e personalize o texto de cada um.</p>
      </div>
      {!envioAtivo && <Aviso tipo="info">O envio geral está desligado acima. As mensagens ligadas aqui só saem depois que você ligar “Envio de mensagens ativo”.</Aviso>}
      {estado?.erro && <Aviso>{estado.erro}</Aviso>}
      {estado?.ok && <Aviso tipo="ok">{estado.ok}</Aviso>}
      <div className="divide-y divide-stone-100 rounded-xl border border-stone-200">
        {GATILHOS.map((g) => <Gatilho key={g.id} gatilho={g} inicial={inicial[g.id]} />)}
      </div>
      <p className="ajuda">Só recebe quem tem telefone no cadastro. A assinatura das preferências vai no fim de todas as mensagens.</p>
      <div className="flex justify-end border-t border-stone-100 pt-4"><BotaoEnviar>Salvar mensagens</BotaoEnviar></div>
    </form>
  );
}

function Gatilho({ gatilho: g, inicial }: { gatilho: (typeof GATILHOS)[number]; inicial: { ativo: boolean; texto: string } }) {
  const [ativo, setAtivo] = useState(inicial.ativo);
  const [texto, setTexto] = useState(inicial.texto);
  const [aberto, setAberto] = useState(false);
  const [teste, setTeste] = useState<{ ok?: string; erro?: string } | null>(null);
  const [testando, iniciarTeste] = useTransition();
  const campo = useRef<HTMLTextAreaElement>(null);

  // Coloca a variável onde está o cursor
  const inserir = (chave: string) => {
    const el = campo.current;
    const trecho = `{${chave}}`;
    if (!el) return setTexto((t) => t + trecho);
    const ini = el.selectionStart ?? texto.length, fim = el.selectionEnd ?? texto.length;
    const novo = texto.slice(0, ini) + trecho + texto.slice(fim);
    setTexto(novo);
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(ini + trecho.length, ini + trecho.length); });
  };

  const testar = () => iniciarTeste(async () => { setTeste(null); setTeste(await testarModeloWhatsApp(g.id, texto)); });

  return (
    <div className="p-4">
      <div className="flex items-start gap-3">
        {g.manual
          ? <span className="mt-0.5 grid h-5 w-9 shrink-0 place-items-center text-stone-400" title="Enviada à mão, sem liga/desliga"><MousePointerClick size={18} /></span>
          : <input type="checkbox" name={`ativo_${g.id}`} checked={ativo} onChange={(e) => setAtivo(e.target.checked)} className="interruptor mt-0.5" aria-label={`Enviar: ${g.rotulo}`} />}
        <button type="button" onClick={() => setAberto((a) => !a)} className="flex min-w-0 flex-1 items-start justify-between gap-3 text-left" aria-expanded={aberto}>
          <span className="min-w-0">
            <span className="block text-sm font-medium text-stone-800">{g.rotulo}{g.manual && <span className="chip ml-2 bg-stone-100 align-middle text-[10px] text-stone-600">manual</span>}</span>
            <span className="mt-0.5 block text-xs leading-relaxed text-stone-500">{g.descricao}</span>
          </span>
          <ChevronDown size={18} className={`mt-0.5 shrink-0 text-stone-400 transition-transform ${aberto ? "rotate-180" : ""}`} />
        </button>
      </div>
      {/* O texto vai no formulário mesmo com o painel fechado */}
      {!aberto && <input type="hidden" name={`texto_${g.id}`} value={texto} />}
      {aberto && (
        <div className="mt-4 space-y-3 sm:pl-12">
          <div>
            <textarea ref={campo} name={`texto_${g.id}`} rows={5} maxLength={LIMITE_TEXTO_MODELO} value={texto} onChange={(e) => setTexto(e.target.value)} className="campo text-sm leading-relaxed" aria-label={`Mensagem: ${g.rotulo}`} />
            <div className="mt-1 flex items-center justify-between text-[11px] text-stone-500">
              <button type="button" onClick={() => setTexto(g.padrao)} className="inline-flex items-center gap-1 hover:text-stone-800"><RotateCcw size={11} /> Restaurar texto padrão</button>
              <span className="tabular-nums">{texto.length}/{LIMITE_TEXTO_MODELO}</span>
            </div>
          </div>
          <div>
            <p className="mb-1.5 text-xs font-medium text-stone-600">Variáveis (toque para inserir)</p>
            <div className="flex flex-wrap gap-1.5">
              {g.variaveis.map((v) => (
                <button key={v.chave} type="button" onClick={() => inserir(v.chave)} title={v.descricao} className="chip bg-stone-100 font-mono text-[11px] text-stone-700 hover:bg-stone-200">{`{${v.chave}}`}</button>
              ))}
            </div>
          </div>
          <div className="rounded-xl bg-emerald-50 p-3">
            <p className="mb-1 text-[11px] font-semibold tracking-wide text-emerald-800 uppercase">Prévia com dados de exemplo</p>
            <p className="text-sm leading-relaxed whitespace-pre-wrap text-stone-800">{preencherModelo(texto, EXEMPLO_MODELO) || "—"}</p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" onClick={testar} disabled={testando || !texto.trim()} className="btn-secundario">
              {testando ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />} Enviar teste
            </button>
            {teste?.ok && <span className="text-sm text-emerald-700">{teste.ok}</span>}
          </div>
          {teste?.erro && <Aviso>{teste.erro}</Aviso>}
        </div>
      )}
    </div>
  );
}
