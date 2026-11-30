import { withRetry, isRetryableHttpError } from './retry.js';

/** Extrai as mensagens de texto do payload de webhook da WhatsApp Cloud API. */
export function parseIncoming(payload) {
  const messages = [];
  for (const entry of payload?.entry ?? []) {
    for (const change of entry.changes ?? []) {
      for (const msg of change.value?.messages ?? []) {
        if (msg.type === 'text' && msg.text?.body) {
          messages.push({ id: msg.id, from: msg.from, text: msg.text.body });
        }
      }
    }
  }
  return messages;
}

export function createWhatsAppClient({ accessToken, phoneNumberId, apiVersion, demoMode, fetchImpl = fetch, log = console.log }) {
  return {
    async sendText(to, text) {
      if (demoMode) {
        log(`[demo] → ${to}: ${text}`);
        return;
      }
      const url = `https://graph.facebook.com/${apiVersion}/${phoneNumberId}/messages`;
      await withRetry(
        async () => {
          const res = await fetchImpl(url, {
            method: 'POST',
            headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ messaging_product: 'whatsapp', to, type: 'text', text: { body: text } }),
          });
          if (!res.ok) {
            const err = new Error(`WhatsApp respondeu ${res.status}`);
            err.status = res.status;
            throw err;
          }
        },
        { retries: 2, shouldRetry: isRetryableHttpError },
      );
    },
  };
}
