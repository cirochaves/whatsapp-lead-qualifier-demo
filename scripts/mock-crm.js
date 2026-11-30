// CRM falso para testar a integração localmente. Uso: npm run mock-crm
import express from 'express';

const app = express();
app.use(express.json());

const seen = new Set();

app.post('/leads', (req, res) => {
  const key = req.get('Idempotency-Key');
  if (key && seen.has(key)) return res.status(200).json({ duplicate: true });
  if (key) seen.add(key);
  console.log('[mock-crm] lead recebido:', req.body);
  res.status(201).json({ ok: true });
});

app.listen(4000, () => console.log('Mock CRM em http://localhost:4000/leads'));
