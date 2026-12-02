"use client";

import { useState, useTransition } from "react";
import { Check, LoaderCircle, Plus, Trash2, Webhook } from "lucide-react";
import { definirWebhookAtivo, excluirWebhook, reenviarWebhook, salvarWebhook } from "./actions";
import type { TentativaWebhook, WebhookPublico } from "@/lib/webhooks";

export function WebhooksForm({ inicial, tentativas }: { inicial: WebhookPublico[]; tentativas: TentativaWebhook[] }) {
  const [editando, setEditando] = useState<string | null>(null);
  const [mensagem, setMensagem] = useState("");
  const [pendente, iniciar] = useTransition();
  const executar = (fn: () => Promise<{ ok?: string; erro?: string } | undefined>) => iniciar(async () => {
    const r = await fn(); setMensagem(r?.erro ?? r?.ok ?? "");
    if (r?.ok) setEditando(null);
  });

  const formulario = (h?: WebhookPublico) => <form key={h?.id ?? "novo"} action={(form) => executar(() => salvarWebhook(form))} className="webhooks-form min-w-0 space-y-4 rounded-2xl p-4 sm:p-5">
    <input type="hidden" name="id" value={h?.id ?? ""} />
    <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2">
      <label className="webhooks-label block min-w-0 text-sm font-medium">Nome<input className="campo mt-1.5 h-11 w-full min-w-0" name="nome" required maxLength={80} defaultValue={h?.nome ?? ""} placeholder="Ex.: Lista do grupo" /></label>
      <label className="webhooks-label block min-w-0 text-sm font-medium">Função<select className="campo mt-1.5 h-11 w-full min-w-0" name="funcao" defaultValue={h?.funcao ?? "lista_participantes"}><option value="lista_participantes">Enviar lista de participantes</option><option value="nova_inscricao">Nova inscrição</option></select></label>
    </div>
    <label className="webhooks-label block min-w-0 text-sm font-medium">URL do endpoint<input className="campo mt-1.5 h-11 w-full min-w-0" name="url" type="url" required defaultValue={h?.url ?? ""} placeholder="https://..." /></label>
    <label className="webhooks-label block min-w-0 text-sm font-medium">Segredo opcional<input className="campo mt-1.5 h-11 w-full min-w-0" name="segredo" type="password" autoComplete="new-password" placeholder={h?.temSegredo ? "Segredo salvo; deixe vazio para manter" : "Bearer token enviado em Authorization"} /></label>
    <div className="flex flex-wrap gap-x-5 gap-y-2">
      {h?.temSegredo && <label className="webhooks-check-label inline-flex min-h-8 items-center gap-2 text-sm"><input type="checkbox" name="removerSegredo" className="accent-violet-600" /> Remover segredo salvo</label>}
      <label className="webhooks-check-label inline-flex min-h-8 items-center gap-2 text-sm"><input type="checkbox" name="ativo" defaultChecked={h?.ativo ?? true} className="accent-violet-600" /> Ativo</label>
    </div>
    <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
      <button disabled={pendente} className="btn-primario inline-flex min-h-11 w-full items-center justify-center gap-2 px-4 sm:w-auto" type="submit">{pendente ? <LoaderCircle size={16} className="animate-spin" /> : <Check size={16} />} Salvar webhook</button>
      {h && <button type="button" disabled={pendente} onClick={() => executar(() => excluirWebhook(h.id))} className="btn-secundario inline-flex min-h-11 w-full items-center justify-center gap-2 px-4 sm:w-auto"><Trash2 size={16} /> Excluir</button>}
      {h && <button type="button" onClick={() => setEditando(null)} className="btn-secundario min-h-11 w-full px-4 sm:w-auto">Cancelar</button>}
    </div>
  </form>;

  return <section className="webhooks-painel cartao min-w-0 space-y-5">
    <header className="min-w-0"><h2 className="webhooks-heading text-lg font-semibold">Webhooks</h2><p className="webhooks-copy mt-1 text-sm">Configure endpoints HTTPS para automações externas. Segredos salvos nunca são enviados ao navegador.</p></header>
    {mensagem && <p role="status" className="webhooks-feedback rounded-xl px-3 py-2 text-sm">{mensagem}</p>}
    <div className="min-w-0 space-y-3">
      {inicial.map((h) => editando === h.id ? formulario(h) : <article key={h.id} className="webhooks-entry grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-center gap-3 rounded-2xl p-4 sm:grid-cols-[auto_minmax(0,1fr)_auto]">
        <span className="webhooks-icon grid size-10 shrink-0 place-items-center rounded-xl"><Webhook size={19} /></span>
        <div className="min-w-0"><p className="webhooks-entry-title break-words font-semibold">{h.nome}</p><p className="webhooks-entry-copy text-xs">{h.funcao === "lista_participantes" ? "Lista · POST sem corpo; o fluxo busca os dados" : "Nova inscrição · POST JSON"} · {h.ativo ? "Ativo" : "Desativado"}{h.temSegredo ? " · segredo configurado" : ""}</p></div>
        <div className="col-span-2 flex min-w-0 items-center gap-3 sm:col-span-1">
          <button type="button" onClick={() => setEditando(h.id)} className="btn-secundario min-h-10 flex-1 px-4 sm:flex-none">Editar</button>
          <button type="button" role="switch" aria-checked={h.ativo} aria-label={`${h.ativo ? "Desativar" : "Ativar"} webhook ${h.nome}`} disabled={pendente} onClick={() => iniciar(async () => {
            const r = await definirWebhookAtivo(h.id, !h.ativo);
            setMensagem(r?.erro ?? r?.ok ?? "");
          })} className="webhooks-switch shrink-0" >
            <span className="webhooks-switch-thumb" />
          </button>
        </div>
      </article>)}
    </div>
    {editando === "novo" ? formulario() : <button type="button" onClick={() => setEditando("novo")} className="btn-secundario inline-flex min-h-11 items-center gap-2 px-4"><Plus size={17} /> Novo webhook</button>}
    <div className="webhooks-log border-t pt-4"><h3 className="webhooks-heading font-semibold">Tentativas recentes</h3>{tentativas.length ? <ul className="mt-3 space-y-2">{tentativas.map((t) => <li key={t.id} className="webhooks-attempt grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-center gap-2 rounded-xl px-3 py-2 text-sm sm:grid-cols-[auto_minmax(0,1fr)_auto]"><span className={t.ok ? "webhooks-ok" : "webhooks-fail"}>{t.ok ? "Enviado" : "Falhou"}</span><span className="webhooks-attempt-copy min-w-0 break-words">{t.webhookNome} · {new Date(t.criadoEm).toLocaleString("pt-BR")}{t.status ? ` · HTTP ${t.status}` : ""}{t.erro ? ` · ${t.erro}` : ""}</span>{!t.ok && <button type="button" disabled={pendente} onClick={() => executar(() => reenviarWebhook(t.id))} className="btn-secundario col-start-2 min-h-9 px-3 sm:col-start-auto">Reenviar</button>}</li>)}</ul> : <p className="webhooks-empty mt-2 text-sm">Nenhuma tentativa registrada.</p>}</div>
  </section>;
}
