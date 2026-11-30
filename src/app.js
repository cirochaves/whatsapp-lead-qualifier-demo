import express from 'express';
import { parseIncoming } from './whatsapp.js';

export function createApp({ qualifier, store, config, log = console.log }) {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/health', (_req, res) => res.json({ ok: true, demoMode: config.demoMode }));

  // Verificação do webhook exigida pela Meta ao cadastrar a URL.
  app.get('/webhook', (req, res) => {
    const { 'hub.mode': mode, 'hub.verify_token': token, 'hub.challenge': challenge } = req.query;
    if (mode === 'subscribe' && token === config.whatsapp.verifyToken) return res.status(200).send(challenge);
    return res.sendStatus(403);
  });

  // Responde 200 na hora e processa depois: a Meta reenvia o webhook se a resposta demorar.
  app.post('/webhook', (req, res) => {
    res.sendStatus(200);
    for (const message of parseIncoming(req.body)) {
      qualifier.handleMessage(message).catch((err) => log(`[webhook] erro: ${err.message}`));
    }
  });

  app.get('/stats', (_req, res) => res.json(store.summary()));

  return app;
}
