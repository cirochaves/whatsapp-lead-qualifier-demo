import Database from 'better-sqlite3';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS leads (
  phone         TEXT PRIMARY KEY,
  data          TEXT NOT NULL DEFAULT '{}',
  score         INTEGER,
  status        TEXT NOT NULL DEFAULT 'em_qualificacao',
  turns         INTEGER NOT NULL DEFAULT 0,
  synced_to_crm INTEGER NOT NULL DEFAULT 0,
  created_at    TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS messages (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  phone      TEXT NOT NULL,
  role       TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
  content    TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Idempotência: o WhatsApp pode reenviar o mesmo webhook.
CREATE TABLE IF NOT EXISTS processed_messages (
  message_id   TEXT PRIMARY KEY,
  processed_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_messages_phone ON messages (phone, id);
`;

export function createStore(dbPath = ':memory:') {
  if (dbPath !== ':memory:') mkdirSync(dirname(dbPath), { recursive: true });
  const db = new Database(dbPath);
  db.pragma('journal_mode = WAL');
  db.exec(SCHEMA);

  const stmts = {
    markProcessed: db.prepare('INSERT OR IGNORE INTO processed_messages (message_id) VALUES (?)'),
    getLead: db.prepare('SELECT * FROM leads WHERE phone = ?'),
    insertLead: db.prepare('INSERT OR IGNORE INTO leads (phone) VALUES (?)'),
    updateLead: db.prepare(`
      UPDATE leads
         SET data = @data, score = @score, status = @status, turns = @turns, updated_at = datetime('now')
       WHERE phone = @phone`),
    markSynced: db.prepare('UPDATE leads SET synced_to_crm = 1 WHERE phone = ?'),
    addMessage: db.prepare('INSERT INTO messages (phone, role, content) VALUES (?, ?, ?)'),
    history: db.prepare(`
      SELECT role, content FROM (
        SELECT id, role, content FROM messages WHERE phone = ? ORDER BY id DESC LIMIT ?
      ) ORDER BY id ASC`),
    summary: db.prepare(`
      SELECT status, COUNT(*) AS total, ROUND(AVG(score), 1) AS media_score
        FROM leads GROUP BY status ORDER BY total DESC`),
  };

  return {
    /** Retorna false se a mensagem já foi processada (webhook duplicado). */
    claimMessage(messageId) {
      return stmts.markProcessed.run(messageId).changes === 1;
    },

    getOrCreateLead(phone) {
      stmts.insertLead.run(phone);
      const row = stmts.getLead.get(phone);
      return { ...row, data: JSON.parse(row.data) };
    },

    saveLead(lead) {
      stmts.updateLead.run({
        phone: lead.phone,
        data: JSON.stringify(lead.data),
        score: lead.score ?? null,
        status: lead.status,
        turns: lead.turns,
      });
    },

    markSynced(phone) {
      stmts.markSynced.run(phone);
    },

    addMessage(phone, role, content) {
      stmts.addMessage.run(phone, role, content);
    },

    history(phone, limit = 20) {
      return stmts.history.all(phone, limit);
    },

    /** Resumo do funil por status, usado no endpoint /stats. */
    summary() {
      return stmts.summary.all();
    },

    close() {
      db.close();
    },
  };
}
