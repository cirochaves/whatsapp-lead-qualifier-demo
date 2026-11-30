import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../src/store.js';
import { createFakeClient } from '../src/fake-llm.js';
import { createQualifier, sanitizeExtracted } from '../src/qualifier.js';

const config = { hotLeadScore: 70, maxTurns: 8 };

function setup({ llm = createFakeClient(), crmFails = false } = {}) {
  const store = createStore(':memory:');
  const sent = [];
  const crmCalls = [];
  const qualifier = createQualifier({
    store,
    llm,
    whatsapp: { sendText: async (to, text) => sent.push({ to, text }) },
    crm: {
      pushLead: async (lead) => {
        if (crmFails) throw new Error('CRM fora do ar');
        crmCalls.push(lead);
      },
    },
    config,
    log: () => {},
  });
  let n = 0;
  const say = (text, id = `m${n++}`) => qualifier.handleMessage({ id, from: '5571999999999', text });
  return { store, sent, crmCalls, say };
}

test('fluxo completo qualifica o lead e envia ao CRM', async () => {
  const { say, crmCalls } = setup();
  await say('oi');
  await say('Ana');
  await say('Empresa Exemplo');
  await say('Gerente de tecnologia, eu decido');
  await say('somos 25 pessoas');
  await say('IA');
  const result = await say('agora');

  assert.equal(result.status, 'com_humano'); // score alto → quente → humano
  assert.equal(crmCalls.length, 1);
  assert.equal(crmCalls[0].data.nome, 'Ana');
  assert.equal(crmCalls[0].data.tamanho_time, 25);
});

test('webhook duplicado não é processado duas vezes', async () => {
  const { say, sent } = setup();
  await say('oi', 'msg-1');
  const second = await say('oi', 'msg-1');
  assert.equal(second.skipped, 'duplicada');
  assert.equal(sent.length, 1);
});

test('pedido de preço transfere para humano', async () => {
  const { say, crmCalls } = setup();
  await say('oi');
  const result = await say('quanto custa?');
  assert.equal(result.status, 'com_humano');
  assert.equal(crmCalls.length, 1);
});

test('depois da transferência o bot fica em silêncio', async () => {
  const { say, sent } = setup();
  await say('oi');
  await say('quero falar com um humano');
  const before = sent.length;
  const result = await say('alô?');
  assert.equal(result.skipped, 'com_humano');
  assert.equal(sent.length, before);
});

test('IA fora do ar gera mensagem de fallback sem quebrar', async () => {
  const llm = { reply: async () => { throw new Error('timeout'); } };
  const { say, sent } = setup({ llm });
  const result = await say('oi');
  assert.equal(result.error, 'llm_indisponivel');
  assert.match(sent[0].text, /instabilidade/);
});

test('falha no CRM não perde o lead', async () => {
  const { say, store } = setup({ crmFails: true });
  await say('oi');
  await say('quanto custa?');
  const lead = store.getOrCreateLead('5571999999999');
  assert.equal(lead.status, 'com_humano');
  assert.equal(lead.synced_to_crm, 0);
});

test('sanitizeExtracted descarta campos desconhecidos e vazios', () => {
  assert.deepEqual(sanitizeExtracted({ nome: ' Ana ', senha: '123', empresa: '' }), { nome: 'Ana' });
});
