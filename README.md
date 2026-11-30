# Bot de qualificação de leads no WhatsApp com Claude API

Bot que conversa com leads pelo WhatsApp, coleta os dados de qualificação com IA, calcula uma nota e envia o lead para o CRM. Quando o lead é quente, pede para falar com uma pessoa ou pergunta sobre preço, a conversa passa para um atendente humano.

> **Versão demo.** Escrevi este repositório do zero para mostrar a arquitetura de um bot que construí e opero em produção. Não há código, prompts, dados de leads nem credenciais da empresa onde o original roda. A empresa "Acme Academy" é fictícia.

## O problema

Leads chegavam pelo WhatsApp a qualquer hora. A qualificação era manual: alguém perguntava nome, empresa, tamanho do time e prazo, copiava tudo para o CRM e só então decidia quem merecia atenção. Lead bom esfriava esperando resposta, e o time gastava tempo com contatos que não iam comprar.

## A solução

- Responde **24/7** em segundos e faz as perguntas de qualificação, uma por vez.
- A **IA extrai os dados** da conversa (tool calling da Claude API); o **código calcula a nota** com regras fixas e testadas.
- Lead quente, pedido de humano ou dúvida sobre preço → **transferência para uma pessoa**, e o bot para de responder.
- Cada lead qualificado vai para o **CRM via API REST**.

## Arquitetura

```mermaid
flowchart LR
    U[Lead no WhatsApp] -->|mensagem| M[WhatsApp Cloud API]
    M -->|webhook POST| W[Express /webhook]
    W -->|responde 200 na hora| M
    W --> Q[Qualificador]
    Q -->|histórico + regras| C[Claude API<br/>tool calling]
    C -->|texto + dados extraídos| Q
    Q --> S[(SQLite<br/>leads, mensagens,<br/>ids processados)]
    Q -->|lead pronto| R[CRM via REST]
    Q -->|resposta| M
    Q -.->|quente ou pedido| H[Atendente humano]
```

| Arquivo | Responsabilidade |
| --- | --- |
| `src/app.js` | Rotas HTTP: verificação do webhook, recebimento de mensagens, `/stats` |
| `src/qualifier.js` | Orquestra a conversa: idempotência, IA, nota, transferência, CRM |
| `src/llm.js` | Cliente da Claude API com prompt de sistema e duas ferramentas |
| `src/fake-llm.js` | IA simulada por regras, para rodar a demo e os testes sem chave |
| `src/scoring.js` | Regras de pontuação (puras e testáveis) |
| `src/store.js` | SQLite com SQL explícito |
| `src/crm.js`, `src/whatsapp.js` | Integrações REST com retry e timeout |

## Decisões técnicas

- **A IA extrai, o código decide.** A nota do lead sai de `scoring.js`, não do modelo. Assim a regra de negócio é previsível, auditável e coberta por testes.
- **Idempotência.** A Meta pode reenviar o mesmo webhook. Cada `message_id` é registrado em `processed_messages`, e mensagem repetida é ignorada.
- **Responder 200 antes de processar.** O webhook confirma o recebimento na hora e processa em seguida, para a Meta não reenviar por demora.
- **Falhas não derrubam a conversa.** IA fora do ar → mensagem de fallback. CRM fora do ar → o lead fica salvo com `synced_to_crm = 0` para reenvio. Chamadas externas têm timeout e retry com backoff só para erros 429/5xx.
- **Humano tem prioridade.** Depois da transferência, o bot não responde mais naquela conversa.
- **Validação do que vem da IA.** Só campos conhecidos são aceitos (`sanitizeExtracted`), com tamanho limitado.

## Como rodar

Requisitos: Node.js 20.12 ou mais novo.

```bash
npm install
cp .env.example .env
npm test            # 12 testes
npm run simulate    # conversa com o bot no terminal (IA simulada)
```

Para usar a Claude API de verdade, coloque `ANTHROPIC_API_KEY` no `.env` e `DEMO_MODE=false`.

Servidor completo com CRM falso:

```bash
npm run mock-crm    # terminal 1: CRM em http://localhost:4000/leads
npm start           # terminal 2: bot em http://localhost:3000
```

Exemplo de webhook (o mesmo formato que a WhatsApp Cloud API envia):

```bash
curl -X POST localhost:3000/webhook -H 'Content-Type: application/json' -d '{
  "entry": [{ "changes": [{ "value": { "messages": [{
    "id": "wamid.teste1", "from": "5500000000000", "type": "text", "text": { "body": "oi" }
  }]}}]}]
}'
curl localhost:3000/stats
```

Com Docker:

```bash
docker build -t lead-bot .
docker run -p 3000:3000 --env-file .env lead-bot
```

## Exemplo de conversa (modo demo)

```text
você > oi
🤖 Oi! Sou a assistente da Acme Academy. Como posso te chamar?
você > Ana
🤖 Prazer! Em qual empresa você trabalha?
você > Empresa Exemplo
🤖 Qual é o seu cargo? E você decide a contratação ou participa da decisão?
você > Coordenadora, eu decido
🤖 Quantas pessoas do time fariam o curso?
você > 30 pessoas
🤖 Qual tema interessa mais: IA, arquitetura de software ou dados?
você > dados
🤖 Para quando vocês precisam disso: agora, em até 3 meses, em até 6 meses ou ainda sem prazo?
você > em 3 meses
[lead] 5500000000000 → com_humano (score 80 (quente))
🤖 Obrigado, Ana! Já tenho tudo o que preciso.
```

## Limitações e próximos passos

- Processamento em memória do processo: em produção com volume alto, uma fila (ex.: BullMQ ou SQS) entre o webhook e o qualificador.
- Reenvio automático ao CRM dos leads com `synced_to_crm = 0` (hoje fica registrado, mas o reenvio é manual).
- Validar a assinatura `X-Hub-Signature-256` da Meta no webhook.
- Só mensagens de texto; áudio e imagem são ignorados.
- Painel com o funil (`/stats` já entrega os números agregados).

## Stack

Node.js · Express · Claude API (Anthropic SDK, tool calling) · WhatsApp Cloud API · SQLite (better-sqlite3) · node:test · Docker

---

Feito por [Ciro Chaves](https://www.linkedin.com/in/cirochavesdev).
