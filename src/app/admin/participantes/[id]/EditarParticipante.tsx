"use client";

import { startTransition, useActionState, useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createPortal } from "react-dom";
import { Pencil, Trash2, X } from "lucide-react";
import { Aviso, Carregando } from "@/components/ui";
import { CampoGenero } from "@/components/CampoGenero";
import { InputTelefone } from "@/components/InputTelefone";
import { InputCPF } from "@/components/InputCPF";
import { CampoEstadoCidade } from "@/components/CampoEstadoCidade";
import { CamposSobreVoce } from "@/components/CamposSobreVoce";
import type { Genero } from "@/components/genero";
import type { Experiencia } from "@/lib/perfil-extra";
import { editarParticipante, excluirParticipante } from "../actions";
import { InputNascimento } from "@/components/InputNascimento";

export type DadosEdicao = {
  nome: string; email: string; telefone: string | null; sexo: Genero | null;
  /** CPF completo, exibido e editável no formulário. */
  cpf: string | null; dataNascimento: string | null;
  endereco: string | null; estado: string | null; cidade: string | null; profissao: string | null;
  experiencia: Experiencia | null; motivacao: string | null; expectativas: string | null;
};

/** Botão "Editar dados" da ficha: abre o formulário de correção dos dados do participante. */
export function EditarParticipante({ userId, dados, podeTrocarEmail, podeExcluir = false }: { userId: string; dados: DadosEdicao; podeTrocarEmail: boolean; podeExcluir?: boolean }) {
  const [aberto, setAberto] = useState(false);
  // Chave nova a cada abertura: o formulário sempre começa com os dados atuais.
  const [versao, setVersao] = useState(0);

  return (
    <>
      <button type="button" onClick={() => { setVersao((v) => v + 1); setAberto(true); }} className="btn-secundario w-full">
        <Pencil size={15} /> Editar dados
      </button>
      {aberto && <Formulario key={versao} userId={userId} dados={dados} podeTrocarEmail={podeTrocarEmail} podeExcluir={podeExcluir} fechar={() => setAberto(false)} />}
    </>
  );
}

function Formulario({ userId, dados, podeTrocarEmail, podeExcluir, fechar }: { userId: string; dados: DadosEdicao; podeTrocarEmail: boolean; podeExcluir: boolean; fechar: () => void }) {
  const [resultado, acao, pendente] = useActionState(editarParticipante.bind(null, userId), undefined);
  const router = useRouter();
  const [confirmando, setConfirmando] = useState(false);
  const [erroExcluir, setErroExcluir] = useState<string>();
  const [excluindo, iniciarExclusao] = useTransition();

  useEffect(() => {
    if (resultado?.ok) fechar();
  }, [resultado, fechar]);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && fechar();
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [fechar]);

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="Editar dados do participante" className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-stone-950/60 backdrop-blur-sm" onClick={fechar} />
      <form
        className="relative z-10 flex max-h-[calc(100dvh-2rem)] w-full max-w-2xl animate-surgir flex-col rounded-2xl border border-stone-200 bg-white shadow-2xl"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          startTransition(() => acao(f));
        }}
      >
        <div className="flex items-start justify-between gap-3 border-b border-stone-100 px-6 py-4">
          <div>
            <h3 className="text-lg font-semibold text-stone-900">Editar dados</h3>
            <p className="text-sm text-stone-500">Use para corrigir o cadastro de {dados.nome}.</p>
          </div>
          <button type="button" onClick={fechar} className="grid h-8 w-8 place-items-center rounded-full text-stone-400 hover:bg-stone-100 hover:text-stone-700" aria-label="Fechar">
            <X size={17} />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto px-6 py-5">
          {resultado?.erro && <Aviso>{resultado.erro}</Aviso>}
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="rotulo" htmlFor="ed-nome">Nome completo</label>
              <input id="ed-nome" name="nome" required maxLength={128} defaultValue={dados.nome} className="campo h-11" />
            </div>
            <div>
              <label className="rotulo" htmlFor="ed-email">E-mail</label>
              <input id="ed-email" name="email" type="email" defaultValue={dados.email} readOnly={!podeTrocarEmail} aria-describedby={podeTrocarEmail ? undefined : "ed-email-ajuda"} className={`campo h-11 ${podeTrocarEmail ? "" : "bg-stone-50 text-stone-500"}`} />
              {!podeTrocarEmail && <p id="ed-email-ajuda" className="mt-1 text-xs text-stone-500">Só o Admin pode trocar o e-mail.</p>}
            </div>
            <div>
              <label className="rotulo" htmlFor="ed-telefone">WhatsApp</label>
              <InputTelefone id="ed-telefone" name="telefone" defaultValue={dados.telefone} className="campo h-11" />
            </div>
            <div>
              <label className="rotulo" htmlFor="ed-cpf">CPF</label>
              <InputCPF id="ed-cpf" name="cpf" defaultValue={dados.cpf} className="campo h-11 tabular-nums" />
            </div>
            <div>
              <label className="rotulo" htmlFor="ed-nasc">Data de nascimento</label>
              <InputNascimento id="ed-nasc" defaultValue={dados.dataNascimento} className="campo h-11" />
            </div>
            <div>
              <label className="rotulo" htmlFor="ed-endereco">Endereço</label>
              <input id="ed-endereco" name="endereco" maxLength={255} defaultValue={dados.endereco ?? ""} className="campo h-11" placeholder="Rua, número, bairro" />
            </div>
          </div>
          <CampoEstadoCidade id="ed" estadoInicial={dados.estado} cidadeInicial={dados.cidade} />
          <CampoGenero id="ed-sexo" inicial={dados.sexo} />
          <CamposSobreVoce id="ed" profissao={dados.profissao} experiencia={dados.experiencia} motivacao={dados.motivacao} expectativas={dados.expectativas} />
        </div>

        {confirmando ? (
          <div className="border-t border-red-100 bg-red-50/60 px-6 py-4">
            <p className="text-sm text-stone-700">
              Excluir <strong>{dados.nome}</strong> da plataforma? A conta, as inscrições e os comprovantes serão apagados e as vagas passam para quem estiver na lista de espera. Não dá para desfazer.
            </p>
            {erroExcluir && <div className="mt-3"><Aviso>{erroExcluir}</Aviso></div>}
            <div className="mt-3 flex justify-end gap-2">
              <button type="button" onClick={() => { setConfirmando(false); setErroExcluir(undefined); }} disabled={excluindo} className="btn-secundario">Voltar</button>
              <button
                type="button"
                disabled={excluindo}
                className="btn border border-red-600 bg-red-600 px-4 text-sm text-white hover:bg-red-700"
                onClick={() => iniciarExclusao(async () => {
                  const r = await excluirParticipante(userId);
                  if (r.erro) return setErroExcluir(r.erro);
                  router.replace("/admin/participantes");
                })}
              >
                {excluindo ? <Carregando /> : <Trash2 size={15} />} Excluir definitivamente
              </button>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2 border-t border-stone-100 px-6 py-4">
            {podeExcluir ? (
              <button type="button" onClick={() => setConfirmando(true)} style={{ color: "#ef4444" }} className="grid h-10 w-10 place-items-center rounded-full transition hover:bg-red-500/10" aria-label="Excluir participante" title="Excluir participante">
                <Trash2 size={18} />
              </button>
            ) : <span />}
            <div className="flex gap-2">
              <button type="button" onClick={fechar} className="btn-secundario">Cancelar</button>
              <button type="submit" disabled={pendente} className="btn-primario">
                {pendente ? <><Carregando /> Salvando…</> : "Salvar alterações"}
              </button>
            </div>
          </div>
        )}
      </form>
    </div>,
    document.body,
  );
}
