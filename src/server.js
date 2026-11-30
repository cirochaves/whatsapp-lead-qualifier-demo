import { config } from './config.js';
import { createStore } from './store.js';
import { createClaudeClient } from './llm.js';
import { createFakeClient } from './fake-llm.js';
import { createWhatsAppClient } from './whatsapp.js';
import { createCrmClient } from './crm.js';
import { createQualifier } from './qualifier.js';
import { createApp } from './app.js';

const useRealLlm = !config.demoMode && config.anthropic.apiKey;

const store = createStore(config.dbPath);
const llm = useRealLlm ? createClaudeClient(config.anthropic) : createFakeClient();
const whatsapp = createWhatsAppClient({ ...config.whatsapp, demoMode: config.demoMode });
const crm = createCrmClient(config.crm);
const qualifier = createQualifier({ store, llm, whatsapp, crm, config });

createApp({ qualifier, store, config }).listen(config.port, () => {
  console.log(`Bot rodando em http://localhost:${config.port} (${useRealLlm ? 'Claude API' : 'modo demo, IA simulada'})`);
});
