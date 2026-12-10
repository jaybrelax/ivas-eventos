"use server";

import { revalidatePath } from "next/cache";
import { ID, Query } from "node-appwrite";
import { createAdminClient } from "@/lib/appwrite";
import { exigir } from "@/lib/auth";
import { HORAS_GESTAO_MAXIMO } from "@/lib/gestao-guardiao-regras";
import { ehUf } from "@/lib/perfil-extra";
import { BUCKET_ID, DB_ID, IA_ROW_ID, INSTITUTO_ROW_ID, TABLES, WHATSAPP_ROW_ID } from "@/lib/config";
import { lerQuantidade } from "@/lib/creditos-regras";
import { listarPlanos } from "@/lib/creditos";
import { lerValor } from "@/lib/pagamento-regras";
import { getConfigIA } from "@/lib/ia";
import { EXEMPLO_MODELO, GATILHOS, LIMITE_TEXTO_MODELO, preencherModelo } from "@/lib/whatsapp-modelos";
import { enviarTextoPara, getConfigWhatsApp, iniciarSessao, listarSessoes, normalizarNumero, qrSessao, statusSessao, urlOpenWAValida, type SessaoOpenWA } from "@/lib/whatsapp";
import { temaValido } from "@/lib/temas";
import { FONTES_TEXTO, FONTES_TITULO, fonteValida } from "@/lib/tipografia";
import { getInstituto, listarTags, listarTipos } from "@/lib/data";
import { lerHeroAgenda, urlImagemExternaValida } from "@/lib/hero-agenda";
import { slugify } from "@/lib/format";
import { conferirImagem } from "@/lib/imagem";
import { arquivoOtimizado } from "@/lib/imagem-servidor";
import { CAMPOS, type Campo, type TabelaEditavel } from "./campos";
import { gravarWebhook, lerWebhooksPrivados, validarUrlWebhook, type FuncaoWebhook, type WebhookPrivado } from "@/lib/webhooks";
import { randomUUID } from "node:crypto";
import { arquivos } from "@/lib/arquivos";

export type Resultado = { ok?: string; erro?: string } | undefined;

export async function salvarPreferenciasCreditos(_: Resultado, form: FormData): Promise<Resultado> {
  await exigir(["admin"]);
  const preferencias = {
    cessaoAtiva: form.get("cessaoAtiva") === "on",
    permitirRecessao: form.get("permitirRecessao") === "on",
    quitarDebitosNaCompra: form.get("quitarDebitosNaCompra") === "on",
    quitarDebitosAoReceberCessao: form.get("quitarDebitosAoReceberCessao") === "on",
    liberarComComprovante: form.get("liberarComComprovante") === "on",
  };
  try {
    await createAdminClient().tablesDB.updateRow({ databaseId: DB_ID, tableId: TABLES.instituto, rowId: INSTITUTO_ROW_ID, data: { config_creditos: JSON.stringify(preferencias) } });
  } catch (e) {
    console.error("Preferências dos créditos:", e instanceof Error ? e.message : e);
    return { erro: "Não foi possível salvar as preferências de créditos. Tente novamente." };
  }
  revalidatePath("/admin/configuracoes");
  revalidatePath("/minha-conta");
  return { ok: "Preferências de créditos atualizadas." };
}

export async function salvarWebhook(form: FormData): Promise<Resultado> {
  await exigir(["admin"]);
  const nome = String(form.get("nome") ?? "").trim().slice(0, 80);
  const funcao = String(form.get("funcao") ?? "") as FuncaoWebhook;
  const url = String(form.get("url") ?? "").trim().slice(0, 2048);
  const id = String(form.get("id") ?? "").trim();
  const ativo = form.get("ativo") === "on";
  const segredo = String(form.get("segredo") ?? "").trim().slice(0, 500);
  const removerSegredo = form.get("removerSegredo") === "on";
  if (!nome) return { erro: "Informe um nome para o webhook." };
  if (funcao !== "lista_participantes" && funcao !== "nova_inscricao") return { erro: "Escolha uma função válida." };
  const erroUrl = validarUrlWebhook(url);
  if (erroUrl) return { erro: erroUrl };
  try {
    let lista = await lerWebhooksPrivados();
    const existente = lista.find((h) => h.id === id);
    const item: WebhookPrivado = { id: existente?.id ?? randomUUID(), nome, funcao, url, ativo, ...(segredo ? { segredo } : !removerSegredo && existente?.segredo ? { segredo: existente.segredo } : {}) };
    lista = existente ? lista.map((h) => h.id === id ? item : h) : [...lista, item];
    await gravarWebhook(lista);
  } catch (e) {
    console.error("Salvar webhook:", e instanceof Error ? e.message : e);
    return { erro: "Não foi possível salvar o webhook. Verifique se a migração do banco foi aplicada." };
  }
  revalidatePath("/admin/configuracoes");
  return { ok: "Webhook salvo." };
}

export async function excluirWebhook(id: string): Promise<Resultado> {
  await exigir(["admin"]);
  try {
    const lista: WebhookPrivado[] = await lerWebhooksPrivados();
    await gravarWebhook(lista.filter((h) => h.id !== id));
  } catch { return { erro: "Não foi possível excluir o webhook." }; }
  revalidatePath("/admin/configuracoes");
  return { ok: "Webhook excluído." };
}

export async function definirWebhookAtivo(id: string, ativo: boolean): Promise<Resultado> {
  await exigir(["admin"]);
  try {
    const lista = await lerWebhooksPrivados();
    if (!lista.some((h) => h.id === id)) return { erro: "Webhook não encontrado." };
    await gravarWebhook(lista.map((h) => h.id === id ? { ...h, ativo } : h));
  } catch (e) {
    console.error("Alterar estado do webhook:", e instanceof Error ? e.message : e);
    return { erro: "Não foi possível alterar o estado do webhook." };
  }
  revalidatePath("/admin/configuracoes");
  return { ok: ativo ? "Webhook ativado." : "Webhook desativado." };
}

export async function reenviarWebhook(tentativaId: string): Promise<Resultado> {
  await exigir(["admin"]);
  const { reexecutarTentativaWebhook } = await import("@/lib/webhooks");
  const r = await reexecutarTentativaWebhook(tentativaId);
  revalidatePath("/admin/configuracoes");
  return r.ok ? { ok: "Webhook reenviado." } : { erro: r.erro ?? "Falha no reenvio." };
}

const HEX = /^#[0-9a-fA-F]{6}$/;

export async function salvarInstituto(_: Resultado, form: FormData): Promise<Resultado> {
  await exigir(["admin"]);
  const { tablesDB } = createAdminClient();
  const atual = await getInstituto();
  const texto = (k: string, max: number) => String(form.get(k) ?? "").trim().slice(0, max);

  const dados: Record<string, unknown> = {
    nome: texto("nome", 120) || "Instituto IVAS",
    nome_curto: texto("nome_curto", 40),
    cor_primaria: HEX.test(texto("cor_primaria", 9)) ? texto("cor_primaria", 9) : atual.cor_primaria,
    cor_secundaria: HEX.test(texto("cor_secundaria", 9)) ? texto("cor_secundaria", 9) : atual.cor_secundaria,
    fonte_titulo: texto("fonte_titulo", 60) || atual.fonte_titulo,
    fonte_texto: texto("fonte_texto", 60) || atual.fonte_texto,
    ritual_numero_inicial: Math.max(1, Number(form.get("ritual_numero_inicial")) || atual.ritual_numero_inicial),
  };
  // Estado e cidade padrão dos cadastros (a cidade só vale junto com um estado válido)
  if (form.has("estado")) {
    const uf = texto("estado", 2);
    dados.estado = ehUf(uf) ? uf : null;
    // Lista de cidades ainda carregando (campo desabilitado não é enviado): mantém a cidade salva.
    const cidadeAnterior = uf === atual.estado ? atual.cidade : null;
    dados.cidade = dados.estado ? (form.has("cidade") ? texto("cidade", 100) || null : cidadeAnterior) : null;
  }

  for (const nome of ["logo", "logo_escura"]) {
    const arquivo = form.get(nome);
    const invalida = arquivo instanceof File && arquivo.size > 0 ? conferirImagem(arquivo, "logo") : null;
    if (invalida) return { erro: invalida };
  }

  try {
    for (const campo of ["logo_file_id", "logo_escura_file_id"] as const) {
      const arquivo = form.get(campo.replace("_file_id", ""));
      const remover = form.get(`remover_${campo}`) === "on";
      const antigo = atual[campo];
      if (arquivo instanceof File && arquivo.size > 0) {
        const { input } = await arquivoOtimizado(arquivo, arquivo.name, "logo");
        const novo = await arquivos.createFile({ bucketId: BUCKET_ID, fileId: ID.unique(), file: input });
        dados[campo] = novo.$id;
        if (antigo) await arquivos.deleteFile({ bucketId: BUCKET_ID, fileId: antigo }).catch(() => {});
      } else if (remover && antigo) {
        dados[campo] = null;
        await arquivos.deleteFile({ bucketId: BUCKET_ID, fileId: antigo }).catch(() => {});
      }
    }
    await tablesDB.upsertRow({ databaseId: DB_ID, tableId: TABLES.instituto, rowId: INSTITUTO_ROW_ID, data: dados });
  } catch (e) {
    console.error(e);
    return { erro: "Não foi possível salvar. Confira o formato da imagem (PNG, JPG, WEBP ou SVG)." };
  }
  revalidatePath("/", "layout");
  return { ok: "Dados do Instituto salvos." };
}

/** Fontes da página pública (título dos eventos e textos). */
export async function salvarTipografia(_: Resultado, form: FormData): Promise<Resultado> {
  await exigir(["admin"]);
  const { tablesDB } = createAdminClient();
  const titulo = fonteValida(form.get("fonte_publica_titulo"), FONTES_TITULO);
  const texto = fonteValida(form.get("fonte_publica_texto"), FONTES_TEXTO);
  if (!titulo || !texto) return { erro: "Escolha uma fonte da lista." };
  try {
    await tablesDB.upsertRow({
      databaseId: DB_ID, tableId: TABLES.instituto, rowId: INSTITUTO_ROW_ID,
      data: { fonte_publica_titulo: titulo, fonte_publica_texto: texto },
    });
  } catch (e) {
    console.error("Tipografia:", e instanceof Error ? e.message : e);
    return { erro: "Não foi possível salvar. Tente de novo." };
  }
  revalidatePath("/", "layout");
  return { ok: "Tipografia salva. A página pública já usa as novas fontes." };
}

/** Tema da interface: um para o painel administrativo e outro para a área pública. */
export async function salvarTemas(_: Resultado, form: FormData): Promise<Resultado> {
  await exigir(["admin"]);
  const admin = temaValido(form.get("tema_admin"));
  const publico = temaValido(form.get("tema_publico"));
  if (!admin || !publico) return { erro: "Escolha um tema da lista." };
  const { tablesDB } = createAdminClient();
  try {
    await tablesDB.upsertRow({
      databaseId: DB_ID, tableId: TABLES.instituto, rowId: INSTITUTO_ROW_ID,
      data: { tema_admin: admin, tema_publico: publico },
    });
  } catch (e) {
    console.error("Temas:", e instanceof Error ? e.message : e);
    return { erro: "Não foi possível salvar. Tente de novo." };
  }
  revalidatePath("/", "layout");
  return { ok: "Temas salvos. A interface já usa a nova aparência." };
}

/** Conteúdo, gradiente e imagens responsivas do topo da agenda pública. */
export async function salvarHeroAgenda(_: Resultado, form: FormData): Promise<Resultado> {
  await exigir(["admin"]);
  const texto = (nome: string) => String(form.get(nome) ?? "").trim();
  const selo = texto("selo");
  const titulo = texto("titulo");
  const descricao = texto("descricao");
  const corTopo = texto("corTopo");
  const corMeio = texto("corMeio");
  const corBase = texto("corBase");
  const opacidadeGradiente = Number(texto("opacidadeGradiente"));
  if (!selo || !titulo || !descricao) return { erro: "Preencha o selo, o título e a descrição." };
  if (selo.length > 60 || titulo.length > 120 || descricao.length > 500) return { erro: "Confira os limites de caracteres dos textos." };
  if (![corTopo, corMeio, corBase].every((cor) => HEX.test(cor))) return { erro: "Escolha cores válidas para o fundo." };
  if (!/^\d{1,3}$/.test(texto("opacidadeGradiente")) || !Number.isInteger(opacidadeGradiente) || opacidadeGradiente < 0 || opacidadeGradiente > 100) return { erro: "Escolha uma opacidade entre 0% e 100%." };
  const fundos = [
    { campo: "fundo_desktop", id: "fundoDesktopFileId", url: "fundoDesktopUrl", rotulo: "Fundo desktop" },
    { campo: "fundo_mobile", id: "fundoMobileFileId", url: "fundoMobileUrl", rotulo: "Fundo celular" },
  ] as const;
  const urls: Record<string, string | null> = {};
  for (const { campo, rotulo } of fundos) {
    const arquivo = form.get(campo);
    if (arquivo instanceof File && arquivo.size > 0) {
      const erro = conferirImagem(arquivo, "hero");
      if (erro) return { erro: `${rotulo}: ${erro}` };
    }
    const digitada = texto(`url_${campo}`);
    urls[campo] = digitada ? urlImagemExternaValida(digitada) : null;
    if (digitada && !urls[campo]) return { erro: `${rotulo}: informe um endereço de imagem válido começando com https://.` };
  }
  const atual = lerHeroAgenda(await getInstituto());
  const dados = { selo, titulo, descricao, corTopo, corMeio, corBase, opacidadeGradiente,
    fundoDesktopFileId: atual.fundoDesktopFileId, fundoMobileFileId: atual.fundoMobileFileId,
    fundoDesktopUrl: atual.fundoDesktopUrl, fundoMobileUrl: atual.fundoMobileUrl,
    mostrarPassadosDoMes: form.get("mostrar_passados_do_mes") === "on" };
  const novos: string[] = [];
  const antigos: string[] = [];
  const { tablesDB } = createAdminClient();
  try {
    for (const { campo, id, url } of fundos) {
      const arquivo = form.get(campo);
      const antigo = atual[id];
      if (arquivo instanceof File && arquivo.size > 0) {
        // Arquivo novo vence a URL
        const { input } = await arquivoOtimizado(arquivo, arquivo.name, "hero");
        const novo = await arquivos.createFile({ bucketId: BUCKET_ID, fileId: ID.unique(), file: input });
        dados[id] = novo.$id;
        dados[url] = null;
        novos.push(novo.$id);
        if (antigo) antigos.push(antigo);
      } else if (form.get(`remover_${campo}`) === "on") {
        dados[id] = null;
        dados[url] = null;
        if (antigo) antigos.push(antigo);
      } else if (urls[campo]) {
        // URL externa no lugar do arquivo: o arquivo antigo sai do armazenamento
        dados[url] = urls[campo];
        dados[id] = null;
        if (antigo) antigos.push(antigo);
      } else {
        dados[url] = null;
      }
    }
    await tablesDB.upsertRow({
      databaseId: DB_ID, tableId: TABLES.instituto, rowId: INSTITUTO_ROW_ID,
      data: { config_hero_agenda: JSON.stringify(dados) },
    });
  } catch (e) {
    await Promise.all(novos.map((id) => arquivos.deleteFile({ bucketId: BUCKET_ID, fileId: id }).catch(() => {})));
    console.error("Hero da agenda:", e instanceof Error ? e.message : e);
    return { erro: "Não foi possível salvar o hero. Confira os arquivos e tente novamente." };
  }
  const semUso = [...new Set(antigos)].filter((id) => id !== dados.fundoDesktopFileId && id !== dados.fundoMobileFileId);
  await Promise.all(semUso.map((id) => arquivos.deleteFile({ bucketId: BUCKET_ID, fileId: id }).catch(() => {})));
  revalidatePath("/eventos");
  revalidatePath("/admin/configuracoes");
  return { ok: "Hero da agenda atualizado." };
}

/** Chave da OpenAI e prompt das capas geradas por IA. Chave em branco mantém a atual. */
export async function salvarChavesApi(_: Resultado, form: FormData): Promise<Resultado> {
  await exigir(["admin"]);
  const { tablesDB } = createAdminClient();
  const nova = String(form.get("openai_api_key") ?? "").trim();
  if (nova && !/^sk-[A-Za-z0-9_-]{20,250}$/.test(nova)) return { erro: "Essa chave não parece válida. Ela começa com “sk-” e não pode ter espaços." };
  const atual = await getConfigIA();
  const permitidos: Record<string, string[]> = {
    model: ["gpt-image-2.5-flare", "gpt-image-2.5-sunburst", "gpt-image-2", "gpt-image-1.5", "gpt-image-1-mini", "chatgpt-image-latest"],
    size: ["auto", "1024x1024", "1536x1024", "1024x1536"], quality: ["auto", "low", "medium", "high"],
    output_format: ["png", "jpeg", "webp"], background: ["auto", "opaque", "transparent"], moderation: ["auto", "low"],
  };
  const opcoes = Object.fromEntries(Object.entries(permitidos).map(([k, valores]) => [k, valores.includes(String(form.get(k))) ? String(form.get(k)) : null]));
  if (Object.values(opcoes).some((v) => v === null)) return { erro: "Confira as opções de geração de imagem." };
  if (opcoes.background === "transparent" && opcoes.output_format === "jpeg") return { erro: "Fundo transparente exige PNG ou WebP." };
  const direcao = String(form.get("art_direction") ?? "").trim();
  const estrutura = String(form.get("prompt_imagem") ?? "").trim();
  if (direcao.length > 6000 || estrutura.length > 12000) return { erro: "A estrutura aceita até 12.000 caracteres e a direção artística até 6.000." };
  if (estrutura.includes("{{art_direction}}") && !direcao) return { erro: "Preencha Art direction para usar {{art_direction}} na estrutura do prompt." };
  // Referências manuais antigas são preservadas para compatibilidade com prompts já salvos.
  const dados: Record<string, unknown> = { prompt_imagem: estrutura || null, config_imagem: JSON.stringify({ ...opcoes, art_direction: direcao, logo_file_id: atual.opcoes.logo_file_id, logo_openai_file_id: atual.opcoes.logo_openai_file_id, logo_origem_file_id: atual.opcoes.logo_origem_file_id }) };
  if (nova) dados.openai_api_key = nova;
  else if (form.get("remover_chave") === "on") dados.openai_api_key = null;
  else if (atual.chave) dados.openai_api_key = atual.chave;
  try {
    await tablesDB.upsertRow({ databaseId: DB_ID, tableId: TABLES.instituto, rowId: IA_ROW_ID, data: dados });
  } catch (e) {
    console.error("Chaves API:", e instanceof Error ? e.message : e);
    return { erro: "Não foi possível salvar. Tente de novo." };
  }
  revalidatePath("/admin/configuracoes");
  revalidatePath("/admin/eventos", "layout");
  return { ok: "Configurações de IA salvas." };
}

/** Gestão do ritual pelo guardião escalado: liga/desliga e duração do acesso (horas). */
export async function salvarGestaoGuardiao(_: Resultado, form: FormData): Promise<Resultado> {
  await exigir(["admin"]);
  const { tablesDB } = createAdminClient();
  const horas = Math.round(Number(String(form.get("gestao_guardiao_horas") ?? "").replace(",", ".")));
  if (!Number.isFinite(horas) || horas < 1 || horas > HORAS_GESTAO_MAXIMO) return { erro: `Informe de 1 a ${HORAS_GESTAO_MAXIMO} horas.` };
  try {
    await tablesDB.upsertRow({
      databaseId: DB_ID, tableId: TABLES.instituto, rowId: INSTITUTO_ROW_ID,
      data: {
        gestao_guardiao_ativa: form.get("ativa") === "on",
        gestao_guardiao_leitura_todos: form.get("leitura_todos") === "on",
        gestao_guardiao_ver_dosagens: form.get("ver_dosagens") === "on",
        gestao_guardiao_ver_financeiro: form.get("ver_financeiro") === "on",
        gestao_guardiao_horas: horas,
        gestao_mestre_escopo: form.get("escopo_mestre") === "todos" ? "todos" : "escalado",
      },
    });
  } catch (e) {
    console.error("Gestão do guardião:", e instanceof Error ? e.message : e);
    return { erro: "Não foi possível salvar. Confira se a migração do banco já foi aplicada." };
  }
  revalidatePath("/", "layout");
  return { ok: "Gestão do ritual atualizada." };
}

/** Textos fixos que aparecem na página de todo ritual: informações gerais e contribuição. */
export async function salvarInformacoes(_: Resultado, form: FormData): Promise<Resultado> {
  await exigir(["admin"]);
  const { tablesDB } = createAdminClient();
  const texto = (k: string) => String(form.get(k) ?? "").trim().slice(0, 5000) || null;
  const valorBruto = String(form.get("valor_contribuicao") ?? "").replace(",", ".").trim();
  const valor = valorBruto && Number.isFinite(Number(valorBruto)) && Number(valorBruto) >= 0 ? Number(valorBruto) : null;
  try {
    await tablesDB.upsertRow({
      databaseId: DB_ID, tableId: TABLES.instituto, rowId: INSTITUTO_ROW_ID,
      data: { info_rituais: texto("info_rituais"), info_contribuicao: texto("info_contribuicao"), valor_contribuicao: valor },
    });
  } catch (e) {
    console.error(e);
    return { erro: "Não foi possível salvar as informações. Tente de novo." };
  }
  revalidatePath("/", "layout");
  return { ok: "Informações salvas." };
}

export async function salvarItem(tabela: TabelaEditavel, _: Resultado, form: FormData): Promise<Resultado> {
  await exigir(["admin"]);
  const def = CAMPOS[tabela];
  const id = String(form.get("$id") ?? "");
  const dados: Record<string, unknown> = {};
  const { tablesDB: bd } = createAdminClient();
  // Foto (ex.: do endereço): sobe o arquivo novo, troca/remove o antigo e guarda só o id do arquivo.
  let fotoAntiga: string | null = null;
  let fotoNova: string | null = null;

  for (const c of def.campos as Campo[]) {
    const bruto = form.get(c.nome);
    if (c.tipo === "foto") {
      const arquivo = bruto instanceof File && bruto.size > 0 ? bruto : null;
      const remover = form.get(`remover_${c.nome}`) === "on";
      if (!arquivo && !remover) continue;
      if (arquivo) {
        const invalida = conferirImagem(arquivo, "foto");
        if (invalida) return { erro: invalida };
      }
      if (id) {
        const atual = await bd.getRow({ databaseId: DB_ID, tableId: TABLES[tabela], rowId: id }).catch(() => null);
        fotoAntiga = (atual?.[c.nome] as string | null | undefined) ?? null;
      }
      if (arquivo) {
        try {
          const { input } = await arquivoOtimizado(arquivo, arquivo.name, "foto");
          fotoNova = (await arquivos.createFile({ bucketId: BUCKET_ID, fileId: ID.unique(), file: input })).$id;
        } catch (e) {
          console.error(e);
          return { erro: "Não foi possível enviar a foto." };
        }
        dados[c.nome] = fotoNova;
      } else dados[c.nome] = null;
      continue;
    }
    if (c.tipo === "checkbox") dados[c.nome] = bruto === "on";
    else if (c.tipo === "number") dados[c.nome] = Number(bruto) || 0;
    else {
      const v = String(bruto ?? "").trim();
      if (c.obrigatorio && !v) return { erro: `Preencha “${c.rotulo}”.` };
      dados[c.nome] = v || null;
    }
  }
  if (tabela === "tipos") {
    // Ícone: nome de um ícone da biblioteca Lucide (letras, números e hífen).
    if (dados.icone && !/^[a-z0-9-]{1,30}$/.test(String(dados.icone))) dados.icone = null;
    if (typeof dados.descricao === "string") dados.descricao = dados.descricao.slice(0, 1000);
    if (!id) {
      dados.slug = slugify(String(dados.nome)) + "-" + Date.now().toString(36);
      // Sem campo de ordem na tela: o tipo novo entra no fim da lista.
      const ultimos = await listarTipos();
      dados.ordem = Math.max(0, ...ultimos.map((t) => t.ordem ?? 0)) + 1;
    }
  }

  if (tabela === "tags") {
    // Ícone: nome de um ícone da biblioteca Lucide (letras, números e hífen).
    if (dados.icone && !/^[a-z0-9-]{1,30}$/.test(String(dados.icone))) dados.icone = null;
    if (typeof dados.descricao === "string") dados.descricao = dados.descricao.slice(0, 3000);
    if (!id) {
      // Sem campo de ordem na tela: a tag nova entra no fim da lista.
      const ultimas = await listarTags();
      dados.ordem = Math.max(0, ...ultimas.map((t) => t.ordem ?? 0)) + 1;
    }
  }

  if (tabela === "planosPacote") {
    const q = lerQuantidade(dados.quantidade);
    if ("erro" in q) return { erro: q.erro };
    const v = lerValor(dados.valor);
    if ("erro" in v) return { erro: v.erro };
    if (v.valor === null) return { erro: "Informe o valor do pacote." };
    dados.quantidade = q.quantidade;
    dados.valor = v.valor;
    if (typeof dados.descricao === "string") dados.descricao = dados.descricao.slice(0, 1000);
    if (!id) {
      // Sem campo de ordem na tela: o pacote novo entra no fim da lista.
      const ultimos = await listarPlanos();
      dados.ordem = Math.max(0, ...ultimos.map((p) => p.ordem ?? 0)) + 1;
    }
  }

  const { tablesDB } = createAdminClient();
  const tableId = TABLES[tabela];
  try {
    if (dados.padrao === true) {
      // Só um item pode ser o padrão.
      const outros = await tablesDB.listRows({ databaseId: DB_ID, tableId, queries: [Query.equal("padrao", true), Query.limit(100)] });
      for (const r of outros.rows) if (r.$id !== id) await tablesDB.updateRow({ databaseId: DB_ID, tableId, rowId: r.$id, data: { padrao: false } });
    }
    if (id) await tablesDB.updateRow({ databaseId: DB_ID, tableId, rowId: id, data: dados });
    else await tablesDB.createRow({ databaseId: DB_ID, tableId, rowId: ID.unique(), data: dados });
  } catch (e) {
    console.error(e);
    if (fotoNova) await arquivos.deleteFile({ bucketId: BUCKET_ID, fileId: fotoNova }).catch(() => {});
    return { erro: "Não foi possível salvar." };
  }
  if (fotoAntiga) await arquivos.deleteFile({ bucketId: BUCKET_ID, fileId: fotoAntiga }).catch(() => {});
  revalidatePath("/admin/configuracoes");
  return { ok: "Salvo." };
}

export async function excluirItem(tabela: TabelaEditavel, id: string): Promise<Resultado> {
  await exigir(["admin"]);
  const { tablesDB } = createAdminClient();
  if (tabela === "tags") {
    const usados = await tablesDB.listRows({ databaseId: DB_ID, tableId: TABLES.eventos, queries: [Query.contains("tags", [id]), Query.limit(1)] });
    if (usados.rows.length) return { erro: "Há eventos com essa tag. Desative-a em vez de excluir." };
  }
  const campoRef = tabela === "tipos" ? "tipo_id" : tabela === "enderecos" ? "endereco_id" : null;
  if (campoRef) {
    const usados = await tablesDB.listRows({ databaseId: DB_ID, tableId: TABLES.eventos, queries: [Query.equal(campoRef, id), Query.limit(1)] });
    if (usados.rows.length)
      return { erro: tabela === "tipos" ? "Há eventos com esse tipo. Desative-o em vez de excluir." : "Há eventos usando esse endereço." };
  }
  if (tabela === "enderecos") {
    const linha = await tablesDB.getRow({ databaseId: DB_ID, tableId: TABLES.enderecos, rowId: id }).catch(() => null);
    const foto = linha?.foto_file_id as string | null | undefined;
    if (foto) await arquivos.deleteFile({ bucketId: BUCKET_ID, fileId: foto }).catch(() => {});
  }
  await tablesDB.deleteRow({ databaseId: DB_ID, tableId: TABLES[tabela], rowId: id });
  revalidatePath("/admin/configuracoes");
  return { ok: "Excluído." };
}

// ───────── WhatsApp (OpenWA) ─────────

/** Conexão com o OpenWA: usa o endereço e a chave digitados, ou os salvos quando o campo da chave fica vazio. */
async function conexaoWhatsApp(url?: string, chaveDigitada?: string) {
  const salvo = await getConfigWhatsApp();
  const endereco = urlOpenWAValida(url ?? salvo.preferencias.url);
  const chave = chaveDigitada?.trim() || salvo.chave;
  if (!endereco) throw new Error("Informe o endereço do OpenWA começando com https://.");
  if (!chave) throw new Error("Informe a chave da API do OpenWA.");
  return { conexao: { url: endereco, chave }, salvo };
}

const erroDe = (e: unknown) => (e instanceof Error ? e.message : "Não foi possível falar com o OpenWA.");

export async function salvarWhatsApp(_: Resultado, form: FormData): Promise<Resultado> {
  await exigir(["admin"]);
  const atual = await getConfigWhatsApp();
  const urlBruta = String(form.get("url") ?? "").trim();
  const url = urlBruta ? urlOpenWAValida(urlBruta) : "";
  if (url === null) return { erro: "O endereço do OpenWA deve começar com https:// (ex.: https://wa.seudominio.com)." };
  const nova = String(form.get("whatsapp_api_key") ?? "").trim();
  if (nova && !/^[\x21-\x7e]{8,500}$/.test(nova)) return { erro: "Essa chave não parece válida. Ela não pode ter espaços." };
  const numeroTeste = String(form.get("numeroTeste") ?? "").replace(/\D/g, "");
  if (numeroTeste && (numeroTeste.length < 10 || numeroTeste.length > 15)) return { erro: "O número de teste deve ter DDI e DDD, só dígitos (ex.: 5592999999999)." };
  const ddiPadrao = String(form.get("ddiPadrao") ?? "").replace(/\D/g, "") || "55";
  if (ddiPadrao.length > 4) return { erro: "O DDI padrão tem até 4 dígitos." };
  const assinatura = String(form.get("assinatura") ?? "").trim();
  if (assinatura.length > 500) return { erro: "A assinatura aceita até 500 caracteres." };
  const sessaoId = String(form.get("sessaoId") ?? "").trim().slice(0, 100);
  const sessaoNome = String(form.get("sessaoNome") ?? "").trim().slice(0, 100);
  const ativo = form.get("ativo") === "on";

  let chave: string | null = atual.chave;
  if (nova) chave = nova;
  else if (form.get("remover_chave") === "on") chave = null;
  if (ativo && (!url || !chave || !sessaoId)) return { erro: "Para ligar o envio, preencha o endereço, a chave e escolha uma sessão." };

  const preferencias = { ativo, url, sessaoId, sessaoNome: sessaoId ? sessaoNome : "", numeroTeste, ddiPadrao, assinatura };
  try {
    const { tablesDB } = createAdminClient();
    await tablesDB.upsertRow({ databaseId: DB_ID, tableId: TABLES.instituto, rowId: WHATSAPP_ROW_ID, data: { whatsapp_api_key: chave, config_whatsapp: JSON.stringify(preferencias) } });
  } catch (e) {
    console.error("WhatsApp:", e instanceof Error ? e.message : e);
    return { erro: "Não foi possível salvar. Confira se a migração do WhatsApp já foi feita e tente de novo." };
  }
  revalidatePath("/admin/configuracoes");
  return { ok: "Configurações do WhatsApp salvas." };
}

export type SessaoResumo = { id: string; nome: string; status: string; telefone: string | null; perfil: string | null; motorCarregado: boolean; erro: string | null };
const resumo = (s: SessaoOpenWA): SessaoResumo => ({ id: s.id, nome: s.name, status: s.status, telefone: s.phone, perfil: s.pushName, motorCarregado: s.engineLoaded, erro: s.lastError });

/** Testa o endereço e a chave digitados e devolve as sessões (sem a chave). */
export async function testarConexaoWhatsApp(url: string, chaveDigitada: string): Promise<{ sessoes?: SessaoResumo[]; erro?: string }> {
  await exigir(["admin"]);
  try {
    const { conexao } = await conexaoWhatsApp(url, chaveDigitada);
    return { sessoes: (await listarSessoes(conexao)).map(resumo) };
  } catch (e) {
    return { erro: erroDe(e) };
  }
}

/** Status da sessão (com a configuração salva) e o QR quando ela espera leitura. */
export async function statusWhatsApp(sessaoId: string): Promise<{ sessao?: SessaoResumo; qr?: string | null; erro?: string }> {
  await exigir(["admin"]);
  try {
    const { conexao } = await conexaoWhatsApp();
    const s = await statusSessao(conexao, sessaoId);
    return { sessao: resumo(s), qr: s.status === "qr_ready" ? await qrSessao(conexao, sessaoId) : null };
  } catch (e) {
    return { erro: erroDe(e) };
  }
}

export async function iniciarSessaoWhatsApp(sessaoId: string): Promise<{ ok?: true; erro?: string }> {
  await exigir(["admin"]);
  try {
    const { conexao } = await conexaoWhatsApp();
    await iniciarSessao(conexao, sessaoId);
    return { ok: true };
  } catch (e) {
    return { erro: erroDe(e) };
  }
}

/** Mensagem de teste para o número salvo; funciona mesmo com o envio automático desligado. */
export async function enviarTesteWhatsApp(): Promise<{ ok?: string; erro?: string }> {
  await exigir(["admin"]);
  try {
    const { conexao, salvo } = await conexaoWhatsApp();
    const p = salvo.preferencias;
    if (!p.sessaoId) return { erro: "Escolha e salve uma sessão antes de testar." };
    const numero = normalizarNumero(p.numeroTeste, p.ddiPadrao);
    if (!numero) return { erro: "Salve um número de teste antes de enviar." };
    const texto = `Mensagem de teste do painel IVAS. Se você recebeu, o WhatsApp está conectado.${p.assinatura ? `\n\n${p.assinatura}` : ""}`;
    const r = await enviarTextoPara(conexao, p.sessaoId, numero, texto);
    return { ok: `Mensagem enviada para +${numero}${r.messageId ? ` (id ${r.messageId.slice(0, 24)})` : ""}. O OpenWA aceitou o envio; a entrega depende do WhatsApp.` };
  } catch (e) {
    return { erro: erroDe(e) };
  }
}

/** Mensagens automáticas do WhatsApp: liga/desliga e texto de cada gatilho. */
export async function salvarMensagensWhatsApp(_: Resultado, form: FormData): Promise<Resultado> {
  await exigir(["admin"]);
  const modelos: Record<string, { ativo: boolean; texto: string }> = {};
  for (const g of GATILHOS) {
    const texto = String(form.get(`texto_${g.id}`) ?? "").trim();
    const ativo = form.get(`ativo_${g.id}`) === "on";
    if (texto.length > LIMITE_TEXTO_MODELO) return { erro: `A mensagem "${g.rotulo}" passa de ${LIMITE_TEXTO_MODELO} caracteres.` };
    if (ativo && !texto) return { erro: `Escreva a mensagem "${g.rotulo}" ou desligue esse envio.` };
    modelos[g.id] = { ativo, texto: texto || g.padrao };
  }
  try {
    const { tablesDB } = createAdminClient();
    await tablesDB.upsertRow({ databaseId: DB_ID, tableId: TABLES.instituto, rowId: WHATSAPP_ROW_ID, data: { mensagens_whatsapp: JSON.stringify(modelos) } });
  } catch (e) {
    console.error("Mensagens WhatsApp:", e instanceof Error ? e.message : e);
    return { erro: "Não foi possível salvar. Confira se a migração das mensagens já foi feita e tente de novo." };
  }
  revalidatePath("/admin/configuracoes");
  return { ok: "Mensagens automáticas salvas." };
}

/** Envia o texto digitado (com valores de exemplo) para o número de teste, sem precisar salvar. */
export async function testarModeloWhatsApp(gatilho: string, texto: string): Promise<{ ok?: string; erro?: string }> {
  await exigir(["admin"]);
  const g = GATILHOS.find((x) => x.id === gatilho);
  if (!g) return { erro: "Mensagem desconhecida." };
  if (!texto.trim()) return { erro: "Escreva a mensagem antes de testar." };
  try {
    const { conexao, salvo } = await conexaoWhatsApp();
    const p = salvo.preferencias;
    if (!p.sessaoId) return { erro: "Escolha e salve uma sessão antes de testar." };
    const numero = normalizarNumero(p.numeroTeste, p.ddiPadrao);
    if (!numero) return { erro: "Salve um número de teste antes de enviar." };
    const corpo = preencherModelo(texto.slice(0, LIMITE_TEXTO_MODELO), EXEMPLO_MODELO);
    await enviarTextoPara(conexao, p.sessaoId, numero, p.assinatura ? `${corpo}\n\n${p.assinatura}` : corpo);
    return { ok: `Teste enviado para +${numero} com dados de exemplo.` };
  } catch (e) {
    return { erro: erroDe(e) };
  }
}
