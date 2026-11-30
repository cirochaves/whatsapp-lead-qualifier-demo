// Conversa com o bot pelo terminal, sem WhatsApp. Uso: npm run simulate
// Com ANTHROPIC_API_KEY definida e DEMO_MODE=false, usa a Claude API de verdade.
import readline from 'node:readline';
import { stdin as input, stdout as output } from 'node:process';
import { config } from '../src/config.js';
import { createStore } from '../src/store.js';
import { createClaudeClient } from '../src/llm.js';
import { createFakeClient } from '../src/fake-llm.js';
import { createQualifier } from '../src/qualifier.js';

const phone = '5500000000000';
const useRealLlm = !config.demoMode && config.anthropic.apiKey;

const store = createStore(':memory:');
const qualifier = createQualifier({
  store,
  llm: useRealLlm ? createClaudeClient(config.anthropic) : createFakeClient(),
  whatsapp: { sendText: async (_to, text) => console.log(`\n🤖 ${text}\n`) },
  crm: { pushLead: async (lead) => console.log('[CRM recebeu]', JSON.stringify(lead.data), 'score:', lead.score) },
  config,
  log: (msg) => console.log(msg),
});

const rl = readline.createInterface({ input, output });
console.log(`Simulador (${useRealLlm ? 'Claude API' : 'IA simulada'}). Digite "sair" para encerrar.`);

let n = 0;
rl.setPrompt('você > ');
rl.prompt();
for await (const text of rl) {
  if (text.trim().toLowerCase() === 'sair') break;
  const result = await qualifier.handleMessage({ id: `sim-${n++}`, from: phone, text });
  if (result.skipped) console.log(`(conversa ${result.skipped}: o bot não responde mais)`);
  rl.prompt();
}
rl.close();
store.close();
