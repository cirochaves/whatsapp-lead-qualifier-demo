import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseResponse } from '../src/llm.js';
import { parseIncoming } from '../src/whatsapp.js';

test('parseResponse junta texto, dados extraídos e transferência', () => {
  const out = parseResponse({
    content: [
      { type: 'text', text: 'Prazer, Ana! ' },
      { type: 'tool_use', id: 't1', name: 'atualizar_lead', input: { nome: 'Ana' } },
      { type: 'tool_use', id: 't2', name: 'transferir_para_humano', input: { motivo: 'preço' } },
    ],
  });
  assert.equal(out.text, 'Prazer, Ana!');
  assert.deepEqual(out.extracted, { nome: 'Ana' });
  assert.equal(out.handoff, 'preço');
});

test('parseIncoming lê o payload da WhatsApp Cloud API e ignora não-texto', () => {
  const payload = {
    entry: [{
      changes: [{
        value: {
          messages: [
            { id: 'wamid.1', from: '5571999999999', type: 'text', text: { body: 'oi' } },
            { id: 'wamid.2', from: '5571999999999', type: 'image', image: {} },
          ],
        },
      }],
    }],
  };
  assert.deepEqual(parseIncoming(payload), [{ id: 'wamid.1', from: '5571999999999', text: 'oi' }]);
});
