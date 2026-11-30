import { withRetry, isRetryableHttpError } from './retry.js';

/** Envia o lead qualificado para um CRM via API REST (qualquer CRM com webhook de entrada). */
export function createCrmClient({ url, apiKey, fetchImpl = fetch, timeoutMs = 8000 }) {
  return {
    async pushLead(lead) {
      const body = {
        telefone: lead.phone,
        ...lead.data,
        score: lead.score,
        status: lead.status,
        origem: 'whatsapp-bot',
      };

      await withRetry(
        async () => {
          const res = await fetchImpl(url, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
              // Mesma chave em toda tentativa: o CRM consegue ignorar duplicatas.
              'Idempotency-Key': `lead-${lead.phone}`,
            },
            body: JSON.stringify(body),
          });
          if (!res.ok) {
            const err = new Error(`CRM respondeu ${res.status}`);
            err.status = res.status;
            throw err;
          }
        },
        { retries: 3, timeoutMs, shouldRetry: isRetryableHttpError },
      );
    },
  };
}
