"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { KeyRound, Link2, Loader2, MessageCircle, Play, PlugZap, RefreshCw, Send, ShieldCheck, Smartphone, Trash2 } from "lucide-react";
import { enviarTesteWhatsApp, iniciarSessaoWhatsApp, salvarWhatsApp, statusWhatsApp, testarConexaoWhatsApp, type SessaoResumo } from "./actions";
import { Aviso, BotaoEnviar } from "@/components/ui";

type Preferencias = { ativo: boolean; url: string; sessaoId: string; sessaoNome: string; numeroTeste: string; ddiPadrao: string; assinatura: string };

const STATUS: Record<string, { rotulo: string; cor: string }> = {
  ready: { rotulo: "Conectado", cor: "bg-emerald-100 text-emerald-800" },
  qr_ready: { rotulo: "Aguardando leitura do QR", cor: "bg-amber-100 text-amber-900" },
  authenticating: { rotulo: "Autenticando", cor: "bg-amber-100 text-amber-900" },
  initializing: { rotulo: "Iniciando", cor: "bg-stone-100 text-stone-700" },
  created: { rotulo: "Criada, não iniciada", cor: "bg-stone-100 text-stone-700" },
  disconnected: { rotulo: "Desconectado", cor: "bg-red-100 text-red-800" },
  action_required: { rotulo: "Precisa de ação no celular", cor: "bg-red-100 text-red-800" },
  failed: { rotulo: "Falhou", cor: "bg-red-100 text-red-800" },
};
const status = (s: string) => STATUS[s] ?? { rotulo: s, cor: "bg-stone-100 text-stone-700" };

export function WhatsAppForm({ chaveMascarada, inicial }: { chaveMascarada: string | null; inicial: Preferencias }) {
  const [estado, acao] = useActionState(salvarWhatsApp, undefined);
  const [remover, setRemover] = useState(false);
  const [url, setUrl] = useState(inicial.url);
  const chaveRef = useRef<HTMLInputElement>(null);
  const [sessoes, setSessoes] = useState<SessaoResumo[] | null>(null);
  const [sessaoId, setSessaoId] = useState(inicial.sessaoId);
  const [conexao, setConexao] = useState<{ erro?: string; ok?: string } | null>(null);
  const [testando, iniciarTeste] = useTransition();

  const sessaoNome = sessoes?.find((s) => s.id === sessaoId)?.nome ?? (sessaoId === inicial.sessaoId ? inicial.sessaoNome : "");

  const testar = () => iniciarTeste(async () => {
    setConexao(null);
    const r = await testarConexaoWhatsApp(url, chaveRef.current?.value ?? "");
    if (r.erro) return setConexao({ erro: r.erro });
    setSessoes(r.sessoes ?? []);
    setConexao({ ok: r.sessoes?.length ? `Conexão funcionando. ${r.sessoes.length} sessão(ões) encontrada(s).` : "Conexão funcionando, mas não há sessões. Crie uma no painel do OpenWA." });
    if (!sessaoId && r.sessoes?.length === 1) setSessaoId(r.sessoes[0].id);
  });

  return (
    <div className="space-y-6">
      <form action={acao} className="cartao space-y-6">
        <div>
          <h2 className="cartao-titulo flex items-center gap-2"><MessageCircle size={18} className="text-emerald-600" /> WhatsApp</h2>
          <p className="cartao-sub">Conexão com o OpenWA instalado no seu servidor, usada para enviar mensagens pelo WhatsApp.</p>
        </div>
        {estado?.erro && <Aviso>{estado.erro}</Aviso>}
        {estado?.ok && <Aviso tipo="ok">{estado.ok}</Aviso>}

        <div>
          <label className="rotulo flex items-center gap-1.5" htmlFor="wa-url"><Link2 size={15} className="text-mata-600" /> Endereço do OpenWA</label>
          <input id="wa-url" name="url" type="url" inputMode="url" autoComplete="off" spellCheck={false} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://wa.seudominio.com" className="campo font-mono" />
          <p className="ajuda">O endereço do painel, sem <code>/api</code> no fim.</p>
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label className="rotulo mb-0 flex items-center gap-1.5" htmlFor="wa-chave"><KeyRound size={15} className="text-mata-600" /> Chave da API</label>
            {chaveMascarada && (
              <button type="button" onClick={() => setRemover((r) => !r)} className={`inline-flex items-center gap-1 text-xs ${remover ? "font-semibold text-red-700" : "text-stone-500 hover:text-red-700"}`}>
                <Trash2 size={12} /> {remover ? "Será removida · desfazer" : "Remover chave"}
              </button>
            )}
          </div>
          <input ref={chaveRef} id="wa-chave" name="whatsapp_api_key" type="password" autoComplete="off" spellCheck={false} disabled={remover}
            placeholder={chaveMascarada ? `Chave salva (${chaveMascarada}). Cole outra para trocar.` : "owa_k1_…"} className="campo font-mono" />
          {remover && <input type="hidden" name="remover_chave" value="on" />}
          <p className="ajuda flex items-start gap-1.5">
            <ShieldCheck size={14} className="mt-0.5 shrink-0 text-emerald-600" />
            A chave fica guardada só no servidor e nunca volta para a tela. Use uma chave com papel operator ou admin.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={testar} disabled={testando || remover} className="btn-secundario">
            {testando ? <Loader2 size={16} className="animate-spin" /> : <PlugZap size={16} />} Testar conexão
          </button>
          {conexao?.ok && <span className="text-sm text-emerald-700">{conexao.ok}</span>}
        </div>
        {conexao?.erro && <Aviso>{conexao.erro}</Aviso>}

        <div>
          <label className="rotulo flex items-center gap-1.5" htmlFor="wa-sessao"><Smartphone size={15} className="text-mata-600" /> Sessão</label>
          {sessoes ? (
            <select id="wa-sessao" value={sessaoId} onChange={(e) => setSessaoId(e.target.value)} className="campo">
              <option value="">Escolha uma sessão</option>
              {sessoes.map((s) => <option key={s.id} value={s.id}>{s.nome} · {status(s.status).rotulo}{s.telefone ? ` · +${s.telefone}` : ""}</option>)}
            </select>
          ) : (
            <p className="campo flex items-center text-sm text-stone-500">{inicial.sessaoNome || (sessaoId ? sessaoId : "Teste a conexão para listar as sessões.")}</p>
          )}
          <input type="hidden" name="sessaoId" value={sessaoId} />
          <input type="hidden" name="sessaoNome" value={sessaoNome} />
        </div>

        <div className="border-t border-stone-100 pt-5">
          <h3 className="text-sm font-semibold text-stone-800">Preferências</h3>
        </div>
        <label className="flex min-h-11 cursor-pointer items-start gap-3">
          <input type="checkbox" name="ativo" defaultChecked={inicial.ativo} className="interruptor mt-0.5" />
          <span><span className="block text-sm font-medium text-stone-800">Envio de mensagens ativo</span><span className="mt-1 block text-xs leading-relaxed text-stone-500">Desligado, o app não envia nenhuma mensagem automática. O botão de teste continua funcionando.</span></span>
        </label>
        <div className="grid gap-4 sm:grid-cols-[8rem_1fr]">
          <div>
            <label className="rotulo" htmlFor="wa-ddi">DDI padrão</label>
            <input id="wa-ddi" name="ddiPadrao" inputMode="numeric" maxLength={4} defaultValue={inicial.ddiPadrao} className="campo tabular-nums" />
          </div>
          <div>
            <label className="rotulo" htmlFor="wa-teste">Número de teste</label>
            <input id="wa-teste" name="numeroTeste" inputMode="tel" defaultValue={inicial.numeroTeste} placeholder="5592999999999" className="campo tabular-nums" />
          </div>
        </div>
        <p className="ajuda -mt-2">O DDI vai na frente dos números cadastrados sem código do país.</p>
        <div>
          <label className="rotulo" htmlFor="wa-assinatura">Assinatura</label>
          <textarea id="wa-assinatura" name="assinatura" rows={2} maxLength={500} defaultValue={inicial.assinatura} placeholder="Instituto IVAS · não responda esta mensagem" className="campo" />
          <p className="ajuda">Opcional. Vai no fim de todas as mensagens.</p>
        </div>

        <div className="flex justify-end border-t border-stone-100 pt-4"><BotaoEnviar>Salvar WhatsApp</BotaoEnviar></div>
      </form>

      {inicial.sessaoId && <PainelSessao sessaoId={inicial.sessaoId} nome={inicial.sessaoNome} numeroTeste={inicial.numeroTeste} />}
    </div>
  );
}

/** Status da sessão salva, QR para conectar e mensagem de teste. */
function PainelSessao({ sessaoId, nome, numeroTeste }: { sessaoId: string; nome: string; numeroTeste: string }) {
  const [sessao, setSessao] = useState<SessaoResumo | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [teste, setTeste] = useState<{ ok?: string; erro?: string } | null>(null);
  const [carregando, iniciar] = useTransition();
  const [enviando, iniciarEnvio] = useTransition();

  const atualizar = () => iniciar(async () => {
    const r = await statusWhatsApp(sessaoId);
    setErro(r.erro ?? null);
    setSessao(r.sessao ?? null);
    setQr(r.qr ?? null);
  });
  useEffect(atualizar, [sessaoId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Enquanto espera o QR ou autentica, confere de novo a cada 5 s
  useEffect(() => {
    if (!sessao || !["qr_ready", "authenticating", "initializing"].includes(sessao.status)) return;
    const t = setTimeout(atualizar, 5000);
    return () => clearTimeout(t);
  }, [sessao]); // eslint-disable-line react-hooks/exhaustive-deps

  const iniciarSessao = () => iniciar(async () => {
    const r = await iniciarSessaoWhatsApp(sessaoId);
    if (r.erro) return setErro(r.erro);
    const s = await statusWhatsApp(sessaoId);
    setErro(s.erro ?? null); setSessao(s.sessao ?? null); setQr(s.qr ?? null);
  });

  const enviar = () => iniciarEnvio(async () => { setTeste(null); setTeste(await enviarTesteWhatsApp()); });

  const st = sessao ? status(sessao.status) : null;
  return (
    <section className="cartao space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="cartao-titulo">Sessão {nome || ""}</h2>
          <p className="cartao-sub">Estado do WhatsApp conectado ao OpenWA.</p>
        </div>
        <button type="button" onClick={atualizar} disabled={carregando} className="btn-icone" aria-label="Atualizar status">
          <RefreshCw size={16} className={carregando ? "animate-spin" : ""} />
        </button>
      </div>
      {erro && <Aviso>{erro}</Aviso>}
      {sessao && st && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className={`chip ${st.cor}`}>{st.rotulo}</span>
          {sessao.telefone && <span className="tabular-nums text-stone-600">+{sessao.telefone}</span>}
          {sessao.perfil && <span className="text-stone-500">· {sessao.perfil}</span>}
        </div>
      )}
      {sessao?.erro && sessao.status !== "ready" && <p className="text-xs text-red-700">{sessao.erro}</p>}
      {sessao && !sessao.motorCarregado && sessao.status !== "ready" && (
        <button type="button" onClick={iniciarSessao} disabled={carregando} className="btn-secundario"><Play size={16} /> Iniciar sessão</button>
      )}
      {qr && (
        <div className="flex flex-col items-center gap-2 rounded-xl bg-white p-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={qr} alt="QR code para conectar o WhatsApp" width={240} height={240} className="h-60 w-60" />
          <p className="text-center text-xs text-stone-600">No celular: WhatsApp › Aparelhos conectados › Conectar aparelho. O QR atualiza sozinho.</p>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-3 border-t border-stone-100 pt-4">
        <button type="button" onClick={enviar} disabled={enviando || !numeroTeste} className="btn-secundario">
          {enviando ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />} Enviar teste
        </button>
        <span className="text-xs text-stone-500">{numeroTeste ? `Para +${numeroTeste}` : "Salve um número de teste para enviar."}</span>
      </div>
      {teste?.ok && <Aviso tipo="ok">{teste.ok}</Aviso>}
      {teste?.erro && <Aviso>{teste.erro}</Aviso>}
    </section>
  );
}
