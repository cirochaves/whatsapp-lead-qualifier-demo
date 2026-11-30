const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Executa `fn` com timeout e novas tentativas com backoff exponencial.
 * Só tenta de novo quando `shouldRetry(err)` for verdadeiro.
 */
export async function withRetry(fn, { retries = 3, baseDelayMs = 300, timeoutMs = 10000, shouldRetry = () => true } = {}) {
  let lastError;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await withTimeout(fn(), timeoutMs);
    } catch (err) {
      lastError = err;
      if (attempt === retries || !shouldRetry(err)) break;
      await sleep(baseDelayMs * 2 ** attempt);
    }
  }
  throw lastError;
}

export function withTimeout(promise, ms) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`Timeout após ${ms} ms`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

/** Erros de rede e respostas 429/5xx valem nova tentativa; 4xx não. */
export function isRetryableHttpError(err) {
  if (err.status === undefined) return true;
  return err.status === 429 || err.status >= 500;
}
