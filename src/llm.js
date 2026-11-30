import Anthropic from '@anthropic-ai/sdk';
import { withRetry, isRetryableHttpError } from './retry.js';

export const SYSTEM_PROMPT = `Você é a assistente virtual da Acme Academy, uma escola fictícia de cursos de tecnologia para empresas.
Seu objetivo é qualificar o lead com uma conversa curta e cordial pelo WhatsApp.

Colete, uma pergunta por vez:
- nome da pessoa
- empresa
- cargo e se ela decide a compra (decisor, influenciador ou usuario)
- tamanho do time que faria o curso (número)
- interesse: ia, arquitetura, dados ou nao_sabe
- prazo: imediato, ate_3_meses, ate_6_meses ou sem_prazo

Regras:
- Sempre que a pessoa informar algum desses dados, chame a ferramenta atualizar_lead com o que foi dito.
- Nunca invente dados. Se a resposta for vaga, pergunte de novo de outro jeito.
- Mensagens curtas (no máximo 3 linhas), sem jargão.
- Se a pessoa pedir para falar com um humano, reclamar ou fizer pergunta sobre preço ou contrato, chame transferir_para_humano.
- Não fale de preços nem prometa descontos.`;

export const TOOLS = [
  {
    name: 'atualizar_lead',
    description: 'Registra os dados de qualificação que o lead informou nesta mensagem. Envie só os campos informados.',
    input_schema: {
      type: 'object',
      properties: {
        nome: { type: 'string' },
        empresa: { type: 'string' },
        cargo: { type: 'string' },
        papel_decisao: { type: 'string', enum: ['decisor', 'influenciador', 'usuario'] },
        tamanho_time: { type: 'integer', minimum: 1 },
        interesse: { type: 'string', enum: ['ia', 'arquitetura', 'dados', 'nao_sabe'] },
        prazo: { type: 'string', enum: ['imediato', 'ate_3_meses', 'ate_6_meses', 'sem_prazo'] },
      },
    },
  },
  {
    name: 'transferir_para_humano',
    description: 'Transfere a conversa para um atendente humano.',
    input_schema: {
      type: 'object',
      properties: { motivo: { type: 'string' } },
      required: ['motivo'],
    },
  },
];

/**
 * Interface comum dos clientes de IA:
 *   reply({ history, lead }) -> { text, extracted, handoff }
 */
export function createClaudeClient({ apiKey, model, timeoutMs }) {
  const client = new Anthropic({ apiKey, maxRetries: 0 });

  const call = (messages) =>
    withRetry(
      () => client.messages.create({ model, max_tokens: 400, system: SYSTEM_PROMPT, tools: TOOLS, messages }),
      { retries: 2, timeoutMs, shouldRetry: isRetryableHttpError },
    );

  return {
    async reply({ history }) {
      const messages = history.map(({ role, content }) => ({ role, content }));
      let response = await call(messages);
      const result = parseResponse(response);

      // Se o modelo só chamou ferramentas, devolvemos o resultado delas para ele escrever a resposta.
      if (!result.text && result.toolUses.length > 0) {
        response = await call([
          ...messages,
          { role: 'assistant', content: response.content },
          {
            role: 'user',
            content: result.toolUses.map((t) => ({ type: 'tool_result', tool_use_id: t.id, content: 'registrado' })),
          },
        ]);
        result.text = parseResponse(response).text;
      }

      return { text: result.text, extracted: result.extracted, handoff: result.handoff };
    },
  };
}

export function parseResponse(response) {
  const out = { text: '', extracted: {}, handoff: null, toolUses: [] };
  for (const block of response.content ?? []) {
    if (block.type === 'text') out.text += block.text;
    if (block.type === 'tool_use') {
      out.toolUses.push(block);
      if (block.name === 'atualizar_lead') Object.assign(out.extracted, block.input);
      if (block.name === 'transferir_para_humano') out.handoff = block.input.motivo ?? 'pedido do lead';
    }
  }
  out.text = out.text.trim();
  return out;
}
