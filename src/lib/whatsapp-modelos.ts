/** Mensagens automáticas do WhatsApp: gatilhos, variáveis e textos padrão. Sem dependências de servidor (usado também na tela). */

export type GatilhoWhatsApp = "cadastro" | "inscricao_pendente" | "inscricao_credito" | "inscricao_espera" | "pacote_pedido" | "pacote_confirmado" | "avaliacao_pedido";

export type ModeloMensagem = { ativo: boolean; texto: string };
export type ModelosWhatsApp = Record<GatilhoWhatsApp, ModeloMensagem>;

type Variavel = { chave: string; descricao: string };

const PESSOA: Variavel[] = [
  { chave: "primeiro_nome", descricao: "Primeiro nome da pessoa" },
  { chave: "nome", descricao: "Nome completo" },
  { chave: "instituto", descricao: "Nome do Instituto" },
];
const EVENTO: Variavel[] = [
  { chave: "evento", descricao: "Título do evento" },
  { chave: "numero_ritual", descricao: "Número do ritual (ex.: 242); vazio se o evento não tem número" },
  { chave: "tipo_evento", descricao: "Tipo do evento (Ritual, Reunião, Feitio, Jejum 3D…)" },
  { chave: "data", descricao: "Data por extenso (ex.: sábado, 12 de dezembro)" },
  { chave: "hora", descricao: "Horário de início" },
  { chave: "local", descricao: "Local do evento" },
  { chave: "link", descricao: "Link da página do evento" },
];
const PAGAMENTO: Variavel[] = [
  { chave: "aviso_pagamento", descricao: "Frase pronta sobre a contribuição, conforme a situação (pendente, paga, com crédito…)" },
  { chave: "pagamento", descricao: "Situação da contribuição (pendente, confirmada, paga com crédito…)" },
  { chave: "valor_contribuicao", descricao: "Valor da contribuição (R$)" },
  { chave: "forma_pagamento", descricao: "Forma de pagamento (Pix, dinheiro ou crédito de pacote)" },
  { chave: "chave_pix", descricao: "Chave Pix padrão do Instituto, com o favorecido" },
  { chave: "saldo_creditos", descricao: "Créditos disponíveis da pessoa depois da inscrição" },
];
const AVALIACAO: Variavel[] = [
  { chave: "link_inscricoes", descricao: "Link para a pessoa ver as participações dela (pede login)" },
  { chave: "link_avaliacao", descricao: "Link direto para avaliar a participação neste ritual (pede login)" },
];
const PACOTE: Variavel[] = [
  { chave: "pacote", descricao: "Nome do pacote" },
  { chave: "quantidade", descricao: "Quantidade de créditos" },
  { chave: "valor", descricao: "Valor do pacote (R$)" },
];

export const GATILHOS: { id: GatilhoWhatsApp; rotulo: string; descricao: string; variaveis: Variavel[]; padrao: string; /** Enviada à mão pelo painel do evento, nunca sozinha: sem chave de liga/desliga. */ manual?: boolean }[] = [
  {
    id: "cadastro", rotulo: "Novo cadastro", descricao: "Quando alguém cria a conta pelo site.", variaveis: PESSOA,
    padrao: "Olá, {primeiro_nome}! Seu cadastro no {instituto} foi criado com sucesso. Seja bem-vindo(a)! 🌿",
  },
  {
    id: "inscricao_pendente", rotulo: "Inscrição realizada · contribuição pendente", descricao: "Quando a pessoa garante a vaga e a contribuição ainda não foi paga. Também vale para isenção, bônus de aniversário e contribuição no dia, com a frase de {aviso_pagamento}.", variaveis: [...PESSOA, ...EVENTO, ...PAGAMENTO],
    padrao: "Olá, {primeiro_nome}! Sua inscrição no {evento} está confirmada.\n\n📅 {data}, às {hora}\n📍 {local}\n\n{aviso_pagamento}\n\nDetalhes: {link}",
  },
  {
    id: "inscricao_credito", rotulo: "Inscrição com crédito de pacote", descricao: "Quando a pessoa se inscreve usando 1 crédito de pacote: a contribuição já fica confirmada.", variaveis: [...PESSOA, ...EVENTO, ...PAGAMENTO],
    padrao: "Olá, {primeiro_nome}! Sua inscrição no {evento} está confirmada e a contribuição já foi paga com 1 crédito do seu pacote. 🙏\n\n📅 {data}, às {hora}\n📍 {local}\n\nSaldo de créditos: {saldo_creditos}\n\nDetalhes: {link}",
  },
  {
    id: "inscricao_espera", rotulo: "Inscrição na lista de espera", descricao: "Quando a pessoa se inscreve, mas as vagas já acabaram.", variaveis: [...PESSOA, ...EVENTO, ...PAGAMENTO],
    padrao: "Olá, {primeiro_nome}! As vagas do {evento} ({data}) estão preenchidas e você entrou na lista de espera. Avisaremos se abrir uma vaga.",
  },
  {
    id: "pacote_pedido", rotulo: "Compra de pacote recebida", descricao: "Quando a pessoa compra um pacote e o pagamento ainda vai ser conferido.", variaveis: [...PESSOA, ...PACOTE],
    padrao: "Olá, {primeiro_nome}! Recebemos seu pedido do pacote {pacote} ({quantidade} créditos, {valor}). Assim que a coordenação confirmar o pagamento, seus créditos ficam disponíveis.",
  },
  {
    id: "pacote_confirmado", rotulo: "Pacote liberado", descricao: "Quando o pagamento do pacote é confirmado e os créditos ficam disponíveis.", variaveis: [...PESSOA, ...PACOTE],
    padrao: "Olá, {primeiro_nome}! O pagamento do pacote {pacote} foi confirmado. Seus {quantidade} créditos já estão disponíveis. 🙏",
  },
  {
    id: "avaliacao_pedido", rotulo: "Pedido de avaliação do ritual", manual: true,
    descricao: "Enviada à mão, pela aba Avaliações da gestão do ritual, para quem você escolher.", variaveis: [...PESSOA, ...EVENTO, ...AVALIACAO],
    padrao: "Olá, {primeiro_nome}! Foi uma alegria ter você no {evento} ({data}). 🌿\n\nSua opinião é muito importante para nós: pode deixar sua avaliação e um depoimento sobre o ritual?\n\nAcesse suas participações: {link_inscricoes}",
  },
];

export const LIMITE_TEXTO_MODELO = 2000;

/** Valores de exemplo para a prévia e para o teste. */
export const EXEMPLO_MODELO: Record<string, string> = {
  primeiro_nome: "Maria", nome: "Maria da Silva", instituto: "IVAS",
  evento: "Ritual Nº 242", tipo_evento: "Ritual", numero_ritual: "242", data: "sábado, 12 de dezembro", hora: "19:00", local: "Sede do Instituto", link: "https://virtudes.net.br/ritual/242",
  pacote: "Pack 4", quantidade: "4", valor: "R$ 400,00",
  aviso_pagamento: "Sua contribuição de R$ 120,00 está pendente. Você pode pagar por Pix: 12.345.678/0001-90 (Instituto IVAS).",
  link_inscricoes: "https://virtudes.net.br/minha-conta?aba=proximos#historico", link_avaliacao: "https://virtudes.net.br/minha-conta/participacao/abc123",
  pagamento: "pendente", valor_contribuicao: "R$ 120,00", forma_pagamento: "Pix", chave_pix: "12.345.678/0001-90 (Instituto IVAS)", saldo_creditos: "0",
};

export function modelosPadrao(): ModelosWhatsApp {
  return Object.fromEntries(GATILHOS.map((g) => [g.id, { ativo: false, texto: g.padrao }])) as ModelosWhatsApp;
}

export function lerModelosWhatsApp(valor: unknown): ModelosWhatsApp {
  const base = modelosPadrao();
  try {
    const o = JSON.parse(typeof valor === "string" ? valor : "{}") ?? {};
    // Texto salvo antes da separação em duas mensagens de inscrição
    if (o.inscricao_confirmada && !o.inscricao_pendente) o.inscricao_pendente = o.inscricao_confirmada;
    for (const g of GATILHOS) {
      const m = o[g.id];
      if (!m || typeof m !== "object") continue;
      const texto = typeof m.texto === "string" && m.texto.trim() ? m.texto.slice(0, LIMITE_TEXTO_MODELO) : g.padrao;
      base[g.id] = { ativo: m.ativo === true, texto };
    }
  } catch { /* fica o padrão */ }
  return base;
}

/** Troca {variavel} pelo valor; variáveis sem valor somem. */
export function preencherModelo(texto: string, valores: Record<string, string | number | null | undefined>) {
  return texto
    .replace(/\{([a-z_]+)\}/g, (_, chave: string) => (chave in valores ? String(valores[chave] ?? "") : `{${chave}}`))
    .replace(/[ \t]+\n/g, "\n")
    .trim();
}
