import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classify, missingFields, scoreLead } from '../src/scoring.js';

test('lead decisor, time grande e prazo imediato é quente', () => {
  const score = scoreLead({
    empresa: 'Empresa X', tamanho_time: 60, prazo: 'imediato', papel_decisao: 'decisor', interesse: 'ia',
  });
  assert.equal(score, 100);
  assert.equal(classify(score), 'quente');
});

test('lead sem prazo e sem poder de decisão é frio', () => {
  const score = scoreLead({ tamanho_time: 1, prazo: 'sem_prazo', papel_decisao: 'usuario', interesse: 'nao_sabe' });
  assert.equal(classify(score), 'frio');
});

test('missingFields aponta o que falta', () => {
  assert.deepEqual(missingFields({ nome: 'Ana', empresa: 'X' }), ['cargo', 'tamanho_time', 'interesse', 'prazo']);
});
