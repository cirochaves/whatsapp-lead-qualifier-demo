import { REQUIRED_FIELDS, classify, missingFields, scoreLead } from './scoring.js';

const ALLOWED_FIELDS = new Set([...REQUIRED_FIELDS, 'papel_decisao']);
const CLOSED_STATUSES = new Set(['com_humano', 'qualificado']);

const FALLBACK_TEXT = 'Tive uma instabilidade aqui. Pode repetir sua última mensagem, por favor?';

/** Aceita só os campos conhecidos e descarta valores vazios vindos da IA. */
export function sanitizeExtracted(extracted) {
  const clean = {};
  for (const [key, value] of Object.entries(extracted ?? {})) {
    if (!ALLOWED_FIELDS.has(key) || value === null || value === undefined || value === '') continue;
    clean[key] = typeof value === 'string' ? value.trim().slice(0, 120) : value;
  }
  return clean;
}

export function createQualifier({ store, llm, whatsapp, crm, config, log = console.log }) {
  async function finish(lead, status, reason) {
    lead.status = status;
    store.saveLead(lead);
    try {
      await crm.pushLead(lead);
      store.markSynced(lead.phone);
    } catch (err) {
      // O lead fica salvo com synced_to_crm = 0 e pode ser reenviado depois.
      log(`[crm] falha ao enviar ${lead.phone}: ${err.message}`);
    }
    log(`[lead] ${lead.phone} → ${status} (${reason})`);
  }

  return {
    async handleMessage({ id, from, text }) {
      if (!store.claimMessage(id)) return { skipped: 'duplicada' };

      const lead = store.getOrCreateLead(from);
      store.addMessage(from, 'user', text);

      // Conversa já está com um humano: o bot não interfere.
      if (CLOSED_STATUSES.has(lead.status)) return { skipped: lead.status };

      let reply;
      try {
        reply = await llm.reply({ history: store.history(from), lead });
      } catch (err) {
        log(`[llm] erro: ${err.message}`);
        await whatsapp.sendText(from, FALLBACK_TEXT);
        store.addMessage(from, 'assistant', FALLBACK_TEXT);
        return { status: lead.status, error: 'llm_indisponivel' };
      }

      lead.data = { ...lead.data, ...sanitizeExtracted(reply.extracted) };
      lead.turns += 1;

      if (reply.handoff) {
        await finish(lead, 'com_humano', reply.handoff);
      } else if (missingFields(lead.data).length === 0) {
        lead.score = scoreLead(lead.data);
        const temperature = classify(lead.score, config.hotLeadScore);
        // Lead quente vai direto para um humano; os demais ficam qualificados no CRM.
        await finish(lead, temperature === 'quente' ? 'com_humano' : 'qualificado', `score ${lead.score} (${temperature})`);
      } else if (lead.turns >= config.maxTurns) {
        await finish(lead, 'com_humano', 'limite de mensagens sem completar a qualificação');
      } else {
        store.saveLead(lead);
      }

      const answer = reply.text || FALLBACK_TEXT;
      await whatsapp.sendText(from, answer);
      store.addMessage(from, 'assistant', answer);

      return { status: lead.status, score: lead.score ?? null, data: lead.data };
    },
  };
}
