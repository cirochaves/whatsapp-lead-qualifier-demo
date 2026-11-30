const env = process.env;

export const config = {
  port: Number(env.PORT ?? 3000),
  // DEMO_MODE=true: não envia nada para o WhatsApp nem para a IA real.
  demoMode: (env.DEMO_MODE ?? 'true') === 'true',

  anthropic: {
    apiKey: env.ANTHROPIC_API_KEY ?? '',
    model: env.ANTHROPIC_MODEL ?? 'claude-sonnet-5-5',
    timeoutMs: Number(env.LLM_TIMEOUT_MS ?? 20000),
  },

  whatsapp: {
    verifyToken: env.WHATSAPP_VERIFY_TOKEN ?? 'troque-este-token',
    accessToken: env.WHATSAPP_ACCESS_TOKEN ?? '',
    phoneNumberId: env.WHATSAPP_PHONE_NUMBER_ID ?? '',
    apiVersion: env.WHATSAPP_API_VERSION ?? 'v21.0',
  },

  crm: {
    url: env.CRM_WEBHOOK_URL ?? 'http://localhost:4000/leads',
    apiKey: env.CRM_API_KEY ?? '',
  },

  dbPath: env.DB_PATH ?? './data/leads.db',
  // A partir desta nota o lead é considerado "quente" e vai para um humano.
  hotLeadScore: Number(env.HOT_LEAD_SCORE ?? 70),
  maxTurns: Number(env.MAX_TURNS ?? 8),
};
