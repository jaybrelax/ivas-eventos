"use server";

import { revalidatePath } from "next/cache";
import { ID } from "node-appwrite";
import { arquivoOtimizado } from "@/lib/imagem-servidor";
import { exigirSessao } from "@/lib/auth";
import { COMPROVANTES_BUCKET_ID } from "@/lib/config";
import { cederCredito, cederCreditos, comprarPacote, quitarDebitoProprio, quitarDebitosSelecionadosProprios, quitarTodosDebitosProprios, usuarioPorEmail, type ResultadoCredito } from "@/lib/creditos";
import { conferirImagem } from "@/lib/imagem";
import { bloqueado, registrarFalha, textoEspera } from "@/lib/limite-taxa";
import { arquivos } from "@/lib/arquivos";

/** Falhas de busca de e-mail por pessoa antes de esperar: impede varrer contas tentando e-mails. */
const MAX_BUSCAS_FALHAS = 8;
const JANELA_BUSCA_MS = 10 * 60_000;

function revalidar() {
  revalidatePath("/minha-conta");
  revalidatePath("/admin/creditos");
  revalidatePath("/admin/eventos", "layout");
}

/** O participante quita um débito dele com 1 crédito do próprio saldo. */
export async function quitarDebitoAction(inscricaoId: string, origem: "inscricao" | "candidatura" = "inscricao"): Promise<ResultadoCredito> {
  const u = await exigirSessao("/minha-conta?aba=creditos");
  try {
    const r = await quitarDebitoProprio(u.id, String(inscricaoId), origem === "candidatura" ? "candidatura" : "inscricao");
    revalidar();
    return r;
  } catch (e) {
    console.error("Quitar débito:", e instanceof Error ? e.message : e);
    return { erro: "Não foi possível quitar agora. Tente de novo." };
  }
}

/** O participante quita todos os débitos que o saldo cobrir. */
export async function quitarTodosDebitosAction(): Promise<ResultadoCredito> {
  const u = await exigirSessao("/minha-conta?aba=creditos");
  try {
    const r = await quitarTodosDebitosProprios(u.id);
    revalidar();
    return r;
  } catch (e) {
    console.error("Quitar débitos:", e instanceof Error ? e.message : e);
    return { erro: "Não foi possível quitar agora. Tente de novo." };
  }
}

/** O participante quita só os débitos que marcou na lista. */
export async function quitarSelecionadosAction(itens: { id: string; origem: "inscricao" | "candidatura" }[]): Promise<ResultadoCredito> {
  const u = await exigirSessao("/minha-conta?aba=creditos");
  const lista = (Array.isArray(itens) ? itens : []).slice(0, 100).map((it) => ({ id: String(it.id), origem: it.origem === "candidatura" ? ("candidatura" as const) : ("inscricao" as const) }));
  try {
    const r = await quitarDebitosSelecionadosProprios(u.id, lista);
    revalidar();
    return r;
  } catch (e) {
    console.error("Quitar selecionados:", e instanceof Error ? e.message : e);
    return { erro: "Não foi possível quitar agora. Tente de novo." };
  }
}

/** O participante compra um pacote do catálogo, informa que pagou (comprovante opcional) e aguarda a coordenação confirmar. */
export async function comprarPacoteAction(planoId: string, form: FormData): Promise<ResultadoCredito> {
  const u = await exigirSessao("/minha-conta?aba=creditos");
  let comprovanteFileId: string | null = null;
  const arquivo = form.get("comprovante");
  if (arquivo instanceof File && arquivo.size > 0) {
    const invalida = conferirImagem(arquivo, "comprovante");
    if (invalida) return { erro: invalida };
    try {
      const novo = await arquivos.createFile({
        bucketId: COMPROVANTES_BUCKET_ID, fileId: ID.unique(), file: (await arquivoOtimizado(arquivo, arquivo.name, "comprovante")).input,
      });
      comprovanteFileId = novo.$id;
    } catch (e) {
      console.error("Comprovante do pacote:", e instanceof Error ? e.message : e);
      return { erro: "Não foi possível enviar o comprovante. Use PNG, JPG ou WEBP." };
    }
  }
  try {
    const r = await comprarPacote(u.id, String(planoId), comprovanteFileId);
    revalidar();
    return { ok: r.ok, erro: r.erro };
  } catch (e) {
    console.error("Comprar pacote:", e instanceof Error ? e.message : e);
    return { erro: "Não foi possível registrar o pacote agora. Tente de novo." };
  }
}

/** Primeiro passo da cessão: confere que existe uma conta ativa com o e-mail e devolve o nome para a pessoa confirmar. */
export async function localizarDestinatarioAction(email: string): Promise<{ nome?: string; erro?: string }> {
  const u = await exigirSessao("/minha-conta?aba=creditos");
  const chave = `ceder:${u.id}`;
  const espera = bloqueado(chave, MAX_BUSCAS_FALHAS);
  if (espera.bloqueado) return { erro: `Muitas tentativas. Tente de novo em ${textoEspera(espera.esperaS)}.` };
  const achado = await usuarioPorEmail(String(email ?? ""));
  if (!achado) {
    registrarFalha(chave, JANELA_BUSCA_MS);
    return { erro: "Não encontramos uma conta com esse e-mail. Confira se a pessoa já tem cadastro." };
  }
  if (achado.id === u.id) return { erro: "Esse é o seu próprio e-mail." };
  return { nome: achado.nome };
}

/** Segundo passo: passa o crédito para a pessoa do e-mail. Só ela poderá usá-lo. */
export async function cederCreditoAction(creditoId: string, email: string): Promise<ResultadoCredito> {
  const u = await exigirSessao("/minha-conta?aba=creditos");
  const achado = await usuarioPorEmail(String(email ?? ""));
  if (!achado) return { erro: "Não encontramos uma conta com esse e-mail." };
  if (achado.id === u.id) return { erro: "Esse é o seu próprio e-mail." };
  try {
    const r = await cederCredito(String(creditoId), u.id, achado.id, u.id);
    revalidar();
    return r.ok ? { ok: `Crédito cedido para ${achado.nome}.` } : r;
  } catch (e) {
    console.error("Ceder crédito:", e instanceof Error ? e.message : e);
    return { erro: "Não foi possível ceder o crédito agora. Tente de novo." };
  }
}

/**
 * Cede créditos de um pacote usando as preferências e o saldo atual conferidos no servidor.
 */
export async function cederCreditosAction(pacoteId: string, quantidade: number, email: string): Promise<ResultadoCredito> {
  const u = await exigirSessao("/minha-conta?aba=creditos");
  const n = Number(quantidade);
  if (!Number.isInteger(n) || n < 1 || n > 100) return { erro: "Escolha de 1 a 100 créditos inteiros." };
  const achado = await usuarioPorEmail(String(email ?? ""));
  if (!achado) return { erro: "Não encontramos uma conta com esse e-mail." };
  if (achado.id === u.id) return { erro: "Esse é o seu próprio e-mail." };
  try {
    const r = await cederCreditos({ pacoteId: String(pacoteId), quantidade: n }, u.id, achado.id, u.id);
    revalidar();
    return r;
  } catch (e) {
    console.error("Ceder créditos:", e instanceof Error ? e.message : e);
  }
  return { erro: "Não foi possível concluir a cessão. Atualize a página para conferir seu saldo antes de tentar novamente." };
}
