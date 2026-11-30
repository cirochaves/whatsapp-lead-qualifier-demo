// Cliente de IA falso, baseado em regras. Serve para rodar a demo sem chave de API
// e para os testes automatizados. Mesma interface de createClaudeClient.

import { REQUIRED_FIELDS, missingFields } from './scoring.js';

const QUESTIONS = {
  nome: 'Oi! Sou a assistente da Acme Academy. Como posso te chamar?',
  empresa: 'Prazer! Em qual empresa você trabalha?',
  cargo: 'Qual é o seu cargo? E você decide a contratação ou participa da decisão?',
  tamanho_time: 'Quantas pessoas do time fariam o curso?',
  interesse: 'Qual tema interessa mais: IA, arquitetura de software ou dados?',
  prazo: 'Para quando vocês precisam disso: agora, em até 3 meses, em até 6 meses ou ainda sem prazo?',
};

const HANDOFF_PATTERN = /\b(humano|atendente|pessoa de verdade|pre[cç]o|valor|quanto custa|contrato)\b/i;

function extractField(field, text) {
  const t = text.trim();
  const lower = t.toLowerCase();
  switch (field) {
    case 'nome':
      return { nome: t.replace(/^(meu nome é|me chamo|sou o|sou a|sou)\s+/i, '').split(/[,.!]/)[0].trim() };
    case 'empresa':
      return { empresa: t.replace(/^(trabalho na|trabalho no|na|no|em)\s+/i, '').split(/[,.!]/)[0].trim() };
    case 'cargo': {
      const papel = /decido|decisor|eu aprovo|sou eu que/.test(lower)
        ? 'decisor'
        : /participo|influencio|indico|recomendo/.test(lower)
          ? 'influenciador'
          : 'usuario';
      return { cargo: t.split(/[,.!]/)[0].trim(), papel_decisao: papel };
    }
    case 'tamanho_time': {
      const n = lower.match(/\d+/);
      return n ? { tamanho_time: Number(n[0]) } : {};
    }
    case 'interesse': {
      if (/\bia\b|intelig/.test(lower)) return { interesse: 'ia' };
      if (/arquitet/.test(lower)) return { interesse: 'arquitetura' };
      if (/dado/.test(lower)) return { interesse: 'dados' };
      return { interesse: 'nao_sabe' };
    }
    case 'prazo': {
      if (/agora|imediat|urgente|j[aá]/.test(lower)) return { prazo: 'imediato' };
      if (/3 meses|tr[eê]s meses|trimestre/.test(lower)) return { prazo: 'ate_3_meses' };
      if (/6 meses|seis meses|semestre/.test(lower)) return { prazo: 'ate_6_meses' };
      return { prazo: 'sem_prazo' };
    }
    default:
      return {};
  }
}

export function createFakeClient() {
  return {
    async reply({ history, lead }) {
      const lastUser = [...history].reverse().find((m) => m.role === 'user')?.content ?? '';

      if (HANDOFF_PATTERN.test(lastUser)) {
        return {
          text: 'Vou te passar para uma pessoa do nosso time, que responde em instantes.',
          extracted: {},
          handoff: 'lead pediu humano ou perguntou sobre preço/contrato',
        };
      }

      const isFirstMessage = history.filter((m) => m.role === 'assistant').length === 0;
      const pending = missingFields(lead.data);
      const asking = isFirstMessage ? null : pending[0];
      const extracted = asking ? extractField(asking, lastUser) : {};

      const merged = { ...lead.data, ...extracted };
      const next = REQUIRED_FIELDS.find((f) => merged[f] === undefined || merged[f] === '');
      const text = next ? QUESTIONS[next] : `Obrigado, ${merged.nome}! Já tenho tudo o que preciso.`;

      return { text, extracted, handoff: null };
    },
  };
}
