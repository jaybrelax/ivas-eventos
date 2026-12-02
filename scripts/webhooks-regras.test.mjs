import assert from "node:assert/strict";
import test from "node:test";
import { lerWebhooksSerializados, montarPayloadInscricaoWebhook, preservarResultadoComWebhook, serializarWebhooks, validarUrlWebhook, webhooksPublicos } from "../src/lib/webhooks-regras.ts";
import { PODE } from "../src/lib/config.ts";

test("admin é o único perfil que pode configurar webhooks", () => {
  assert.deepEqual(PODE.configurar, ["admin"]);
});

test("endpoints exigem HTTPS e bloqueiam host local ou IP privado", () => {
  assert.equal(validarUrlWebhook("http://hooks.example.com/run"), "Use uma URL HTTPS.");
  assert.match(validarUrlWebhook("https://localhost/run") ?? "", /locais/);
  assert.match(validarUrlWebhook("https://192.168.1.9/run") ?? "", /privado/);
  assert.equal(validarUrlWebhook("https://hooks.example.com/run"), null);
});

test("configuração pública informa apenas se há segredo e nunca o valor", () => {
  const publico = webhooksPublicos([{ id: "1", nome: "Lista", funcao: "lista_participantes", url: "https://hooks.example.com", ativo: true, segredo: "nao-vazar" }]);
  assert.deepEqual(publico, [{ id: "1", nome: "Lista", funcao: "lista_participantes", url: "https://hooks.example.com", ativo: true, temSegredo: true }]);
  assert.equal(JSON.stringify(publico).includes("nao-vazar"), false);
});

test("configuração persiste e recupera a lista JSON", () => {
  const itens = [{ id: "1", nome: "Lista", funcao: "lista_participantes", url: "https://hooks.example.com", ativo: true, segredo: "s3cr3t" }];
  assert.deepEqual(lerWebhooksSerializados(serializarWebhooks(itens)), itens);
  assert.deepEqual(lerWebhooksSerializados("{"), []);
});

test("payload preserva modalidade e créditos não definidos como null e zero", () => {
  assert.deepEqual(montarPayloadInscricaoWebhook({ nome: "Ana", telefone: null, titulo: "Ritual", eventoId: "ev1" }), {
    nome: "Ana", telefone: null, titulo_evento: "Ritual", evento_id: "ev1", forma_pagamento: null, creditos: 0,
  });
  assert.deepEqual(montarPayloadInscricaoWebhook({ nome: "Ana", telefone: "(43) 99999-9999", titulo: "Ritual", eventoId: "ev1", formaPagamento: "pacote", creditos: 1 }).forma_pagamento, "pacote");
});

test("falha de endpoint pode ser absorvida sem alterar o resultado da inscrição", async () => {
  const inscricao = { ok: "Participação confirmada!" };
  const resultado = await preservarResultadoComWebhook(inscricao, () => Promise.reject(new Error("endpoint indisponível")));
  assert.deepEqual(resultado, inscricao);
});
