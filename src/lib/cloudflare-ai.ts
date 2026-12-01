export type CloudflareImageResult = { image: string; mimeType: string };

export class CloudflareAIError extends Error {
  status: number;
  retryable: boolean;

  constructor(message: string, status = 502, retryable = false) {
    super(message);
    this.name = 'CloudflareAIError';
    this.status = status;
    this.retryable = retryable;
  }
}

const RETRYABLE_STATUSES = new Set([408, 429, 500, 502, 503, 504]);
const MAX_ATTEMPTS = 3;
const MAX_RETRY_DELAY_MS = 6_000;

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function getCloudflareConfig() {
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID?.trim();
  const apiToken = process.env.CLOUDFLARE_API_TOKEN?.trim();
  if (!accountId || !apiToken) {
    throw new CloudflareAIError(
      'Cloudflare image generation is not configured. Add CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN to the server environment.',
      503,
      false
    );
  }
  return { accountId, apiToken };
}

function isDailyQuotaExhausted(detail: string): boolean {
  return /neuron|daily\s+(?:free\s+)?(?:limit|allocation|quota)|free\s+allocation|exceeded.*limit/i.test(detail);
}

function parseRetryAfterMs(header: string | null): number | null {
  if (!header) return null;
  const seconds = Number(header);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.min(MAX_RETRY_DELAY_MS, Math.max(250, Math.round(seconds * 1000)));
  }
  const dateMs = Date.parse(header);
  if (Number.isFinite(dateMs)) {
    const delta = dateMs - Date.now();
    if (delta > 0) return Math.min(MAX_RETRY_DELAY_MS, delta);
  }
  return null;
}

function backoffDelayMs(attempt: number, retryAfterMs: number | null): number {
  if (retryAfterMs !== null) return retryAfterMs;
  const base = Math.min(MAX_RETRY_DELAY_MS, 700 * 2 ** (attempt - 1));
  const jitter = Math.floor(Math.random() * 450);
  return Math.min(MAX_RETRY_DELAY_MS, base + jitter);
}

async function parseCloudflareImageResponse(response: Response): Promise<CloudflareImageResult> {
  const contentType = response.headers.get('content-type') || '';

  if (response.ok && contentType.startsWith('image/')) {
    const buffer = Buffer.from(await response.arrayBuffer());
    if (!buffer.length) {
      throw new CloudflareAIError('Cloudflare returned an empty image response.', 502, true);
    }
    const mimeType = contentType.split(';')[0].trim() || 'image/jpeg';
    return { image: buffer.toString('base64'), mimeType };
  }

  const text = await response.text().catch(() => '');
  let payload: Record<string, unknown> = {};
  try {
    payload = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    payload = {};
  }

  if (!response.ok || payload.success === false) {
    const detail = JSON.stringify(payload.errors || payload || text).slice(0, 500);
    if (isDailyQuotaExhausted(detail)) {
      throw new CloudflareAIError(
        `Cloudflare Workers AI daily free Neuron limit reached (${response.status}). Upgrade Cloudflare to Workers Paid ($5/mo + $0.011 per 1,000 Neurons) to remove the 10,000 Neurons/day cap. Detail: ${detail}`,
        429,
        false
      );
    }
    const status = response.status === 429 ? 429 : response.status === 504 ? 504 : response.status >= 500 ? 503 : 502;
    const retryable = RETRYABLE_STATUSES.has(response.status);
    throw new CloudflareAIError(`Cloudflare image request failed (${response.status}): ${detail}`, status, retryable);
  }

  const result = (payload.result || payload) as Record<string, unknown>;
  const image = result.image || result.output || result.data;
  if (typeof image !== 'string' || !image.length) {
    throw new CloudflareAIError('Cloudflare returned no generated image.', 502, true);
  }

  const mimeType = typeof result.mimeType === 'string' && result.mimeType ? result.mimeType : 'image/jpeg';
  return { image, mimeType };
}

async function runCloudflareImageWithRetry(
  buildRequest: (signal: AbortSignal) => Promise<Response>,
  timeoutMs: number
): Promise<CloudflareImageResult> {
  let lastError: CloudflareAIError | null = null;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let retryAfterMs: number | null = null;

    try {
      const response = await buildRequest(controller.signal);
      retryAfterMs = parseRetryAfterMs(response.headers.get('retry-after'));
      return await parseCloudflareImageResponse(response);
    } catch (error) {
      if (error instanceof CloudflareAIError) {
        lastError = error;
      } else if (error instanceof Error && (error.name === 'AbortError' || error.name === 'TimeoutError')) {
        lastError = new CloudflareAIError(
          `Cloudflare image request timed out after ${Math.round(timeoutMs / 1000)}s.`,
          504,
          true
        );
      } else {
        lastError = new CloudflareAIError(
          error instanceof Error ? `Cloudflare network error: ${error.message}` : 'Cloudflare image request failed.',
          503,
          true
        );
      }

      if (!lastError.retryable || attempt >= MAX_ATTEMPTS) {
        throw lastError;
      }

      await sleep(backoffDelayMs(attempt, retryAfterMs));
    } finally {
      clearTimeout(timer);
    }
  }

  throw lastError ?? new CloudflareAIError('Cloudflare image generation failed.', 502, false);
}

export async function generateCloudflareImage(
  model: string,
  input: Record<string, unknown>
): Promise<CloudflareImageResult> {
  const { accountId, apiToken } = getCloudflareConfig();
  const url = `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/${model}`;
  const body = JSON.stringify(input);

  return runCloudflareImageWithRetry(
    signal =>
      fetch(url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiToken}`,
          'Content-Type': 'application/json'
        },
        body,
        cache: 'no-store',
        signal
      }),
    25_000
  );
}

export async function generateCloudflareImageFromReference(
  model: string,
  input: { prompt: string; imageBase64: string; mimeType: string; width: number; height: number; guidance?: number }
): Promise<CloudflareImageResult> {
  const { accountId, apiToken } = getCloudflareConfig();
  const url = `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/${model}`;
  const ext = input.mimeType === 'image/png' ? 'png' : input.mimeType === 'image/webp' ? 'webp' : 'jpg';
  const imageBytes = Buffer.from(input.imageBase64, 'base64');

  return runCloudflareImageWithRetry(signal => {
    const form = new FormData();
    form.append('prompt', input.prompt);
    form.append('input_image_0', new Blob([imageBytes], { type: input.mimeType }), `portrait.${ext}`);
    form.append('width', String(input.width));
    form.append('height', String(input.height));
    if (input.guidance !== undefined) form.append('guidance', String(input.guidance));

    return fetch(url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiToken}` },
      body: form,
      cache: 'no-store',
      signal
    });
  }, 35_000);
}
