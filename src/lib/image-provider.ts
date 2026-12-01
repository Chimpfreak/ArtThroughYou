import {
  CloudflareAIError,
  generateCloudflareImage,
  generateCloudflareImageFromReference,
  type CloudflareImageResult
} from './cloudflare-ai';

export type GeneratedImageResult = CloudflareImageResult & {
  provider: 'colab' | 'cloudflare';
  model: string;
  fallbackUsed?: boolean;
};

export type ImageProviderKind = 'colab' | 'cloudflare' | 'none';

export class ImageProviderError extends Error {
  status: number;
  provider: ImageProviderKind;
  retryable: boolean;
  tunnelOffline: boolean;

  constructor(
    message: string,
    status = 502,
    provider: ImageProviderKind = 'none',
    retryable = false,
    tunnelOffline = false
  ) {
    super(message);
    this.name = 'ImageProviderError';
    this.status = status;
    this.provider = provider;
    this.retryable = retryable;
    this.tunnelOffline = tunnelOffline;
  }
}

const MAX_COLAB_ATTEMPTS = 2;
const RETRYABLE_COLAB_STATUSES = new Set([408, 429, 500, 502, 503, 504]);
const MAX_SCHNELL_PROMPT_CHARS = 2000;
const COLAB_CIRCUIT_BREAKER_MS = 30_000;

// When a Colab tunnel is clearly offline (HTTP 530 / DNS missing / connection refused),
// skip hammering the dead tunnel for 30s so fallback to Cloudflare is instant, then auto-recheck.
let colabOfflineUntil = 0;

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function normalizeBaseUrl(raw: string | undefined): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return parsed.toString().replace(/\/+$/, '');
  } catch {
    return null;
  }
}

export function getColabConfig(): { baseUrl: string; token: string | null } | null {
  const baseUrl = normalizeBaseUrl(process.env.COLAB_API_URL);
  if (!baseUrl) return null;
  const token = process.env.COLAB_API_TOKEN?.trim() || null;
  return { baseUrl, token };
}

export function isCloudflareConfigured(): boolean {
  return Boolean(process.env.CLOUDFLARE_ACCOUNT_ID?.trim() && process.env.CLOUDFLARE_API_TOKEN?.trim());
}

export function isForcedProvider(): 'colab' | 'cloudflare' | null {
  const forced = process.env.IMAGE_PROVIDER?.trim().toLowerCase();
  if (forced === 'colab' || forced === 'cloudflare') return forced;
  return null;
}

export function getActiveImageProvider(): ImageProviderKind {
  const forced = isForcedProvider();
  if (forced === 'colab') return getColabConfig() ? 'colab' : 'none';
  if (forced === 'cloudflare') return isCloudflareConfigured() ? 'cloudflare' : 'none';
  if (getColabConfig()) return 'colab';
  if (isCloudflareConfigured()) return 'cloudflare';
  return 'none';
}

export function canFallbackToCloudflare(): boolean {
  return isForcedProvider() !== 'colab' && isCloudflareConfigured();
}

function buildColabHeaders(token: string | null): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'ngrok-skip-browser-warning': 'true'
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

function isTunnelDeadError(status: number, detail: string): boolean {
  return status === 530 || status === 404 || /origin.*unreachable|tunnel.*not found|cloudflare tunnel|argo tunnel/i.test(detail);
}

async function callColabEndpoint(
  endpointPath: '/generate' | '/generate-portrait',
  payload: Record<string, unknown>,
  timeoutMs: number
): Promise<GeneratedImageResult> {
  const cfg = getColabConfig();
  if (!cfg) {
    throw new ImageProviderError(
      'Google Colab image server is not configured. Set COLAB_API_URL (and COLAB_API_TOKEN) in your server environment variables.',
      503,
      'colab',
      false,
      true
    );
  }

  if (canFallbackToCloudflare() && Date.now() < colabOfflineUntil) {
    throw new ImageProviderError(
      'Google Colab tunnel recently appeared offline; temporarily failing over to Cloudflare.',
      503,
      'colab',
      false,
      true
    );
  }

  const url = `${cfg.baseUrl}${endpointPath}`;
  const body = JSON.stringify(payload);
  // Allow fewer retries when Cloudflare fallback is ready so visitors don't wait if Colab is off.
  const maxAttempts = canFallbackToCloudflare() ? MAX_COLAB_ATTEMPTS : 3;
  let lastError: ImageProviderError | null = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: buildColabHeaders(cfg.token),
        body,
        cache: 'no-store',
        signal: controller.signal
      });

      const contentType = response.headers.get('content-type') || '';
      if (response.ok && contentType.startsWith('image/')) {
        const bytes = Buffer.from(await response.arrayBuffer());
        if (!bytes.length) {
          throw new ImageProviderError('Google Colab GPU returned an empty image.', 502, 'colab', true, false);
        }
        colabOfflineUntil = 0;
        return {
          image: bytes.toString('base64'),
          mimeType: contentType.split(';')[0].trim() || 'image/jpeg',
          provider: 'colab',
          model: 'black-forest-labs/FLUX.2-klein-4B'
        };
      }

      const text = await response.text().catch(() => '');
      let data: Record<string, unknown> = {};
      try {
        data = text ? (JSON.parse(text) as Record<string, unknown>) : {};
      } catch {
        data = {};
      }

      if (!response.ok) {
        const detail = typeof data.detail === 'string'
          ? data.detail
          : typeof data.error === 'string'
            ? data.error
            : text.slice(0, 300) || `HTTP ${response.status}`;

        if (response.status === 401 || response.status === 403) {
          throw new ImageProviderError(
            `Google Colab API token mismatch (${response.status}). Confirm COLAB_API_TOKEN matches the token printed by your Colab notebook.`,
            502,
            'colab',
            false,
            false
          );
        }

        const tunnelOffline = isTunnelDeadError(response.status, detail);
        const retryable = !tunnelOffline && RETRYABLE_COLAB_STATUSES.has(response.status);
        const status = response.status === 429 ? 429 : response.status === 504 ? 504 : 503;
        const msg = tunnelOffline
          ? `Could not reach your Google Colab tunnel (${response.status}). Make sure the Colab server cell is still running and COLAB_API_URL matches the current tunnel URL.`
          : `Google Colab GPU request failed (${response.status}): ${detail}`;

        throw new ImageProviderError(msg, status, 'colab', retryable, tunnelOffline);
      }

      const image = data.image || data.output || data.data;
      if (typeof image !== 'string' || !image.length) {
        throw new ImageProviderError('Google Colab server returned no image payload.', 502, 'colab', true, false);
      }

      colabOfflineUntil = 0;
      return {
        image,
        mimeType: typeof data.mimeType === 'string' && data.mimeType ? data.mimeType : 'image/jpeg',
        provider: 'colab',
        model: typeof data.model === 'string' && data.model ? data.model : 'black-forest-labs/FLUX.2-klein-4B'
      };
    } catch (error) {
      if (error instanceof ImageProviderError) {
        lastError = error;
      } else if (error instanceof Error && (error.name === 'AbortError' || error.name === 'TimeoutError')) {
        lastError = new ImageProviderError(
          `Google Colab GPU timed out after ${Math.round(timeoutMs / 1000)}s. Your GPU queue may be busy or the Colab session paused.`,
          504,
          'colab',
          true,
          false
        );
      } else {
        const msg = error instanceof Error ? error.message : 'network error';
        // Connection refused / DNS ENOTFOUND means the Colab runtime or tunnel is shut down -> fail over fast!
        lastError = new ImageProviderError(
          `Could not connect to Google Colab server (${msg}).`,
          503,
          'colab',
          false,
          true
        );
      }

      if (lastError.tunnelOffline) {
        colabOfflineUntil = Date.now() + COLAB_CIRCUIT_BREAKER_MS;
      }

      if (!lastError.retryable || attempt >= maxAttempts) {
        throw lastError;
      }

      await sleep(600 * 2 ** (attempt - 1) + Math.floor(Math.random() * 250));
    } finally {
      clearTimeout(timer);
    }
  }

  throw lastError ?? new ImageProviderError('Google Colab image generation failed.', 502, 'colab', false, false);
}

async function runCloudflareArtwork(fullPrompt: string, fallbackUsed = false): Promise<GeneratedImageResult> {
  try {
    const clampedPrompt = fullPrompt.length > MAX_SCHNELL_PROMPT_CHARS
      ? fullPrompt.slice(0, MAX_SCHNELL_PROMPT_CHARS)
      : fullPrompt;
    const generated = await generateCloudflareImage('@cf/black-forest-labs/flux-1-schnell', {
      prompt: clampedPrompt,
      steps: 4
    });
    return {
      ...generated,
      provider: 'cloudflare',
      model: '@cf/black-forest-labs/flux-1-schnell',
      fallbackUsed
    };
  } catch (e) {
    const status = e instanceof CloudflareAIError ? e.status : 502;
    throw new ImageProviderError(e instanceof Error ? e.message : 'Image generation failed.', status, 'cloudflare');
  }
}

async function runCloudflarePortrait(
  input: { prompt: string; imageBase64: string; mimeType: string; width: number; height: number },
  fallbackUsed = false
): Promise<GeneratedImageResult> {
  try {
    const generated = await generateCloudflareImageFromReference('@cf/black-forest-labs/flux-2-klein-4b', {
      prompt: input.prompt,
      imageBase64: input.imageBase64,
      mimeType: input.mimeType,
      width: input.width,
      height: input.height,
      guidance: 4.5
    });
    return {
      ...generated,
      provider: 'cloudflare',
      model: '@cf/black-forest-labs/flux-2-klein-4b',
      fallbackUsed
    };
  } catch (e) {
    const status = e instanceof CloudflareAIError ? e.status : 502;
    throw new ImageProviderError(
      e instanceof Error ? e.message : 'AI face portrait generation failed.',
      status,
      'cloudflare'
    );
  }
}

export async function generateArtworkImage(input: {
  prompt: string;
  kind?: 'chapter' | 'portrait';
}): Promise<GeneratedImageResult> {
  const fullPrompt = `Create a museum-quality personal artwork based on this art direction: ${input.prompt}. Make the image visually coherent, richly detailed and appropriate to its historical art movement. No text, lettering, logos or watermark-like graphics.`;
  const provider = getActiveImageProvider();

  if (provider === 'colab') {
    const size = input.kind === 'chapter' ? 512 : 768;
    const timeoutMs = canFallbackToCloudflare() ? 22_000 : 45_000;
    try {
      return await callColabEndpoint(
        '/generate',
        {
          prompt: fullPrompt,
          width: size,
          height: size,
          steps: 4
        },
        timeoutMs
      );
    } catch (colabError) {
      if (canFallbackToCloudflare()) {
        console.warn(
          '[image-provider] Colab /generate unavailable; automatically falling back to Cloudflare Workers AI:',
          colabError instanceof Error ? colabError.message : colabError
        );
        return runCloudflareArtwork(fullPrompt, true);
      }
      throw colabError;
    }
  }

  if (provider === 'cloudflare') {
    return runCloudflareArtwork(fullPrompt, false);
  }

  throw new ImageProviderError(
    'No image generation backend is configured. Set COLAB_API_URL (from your Google Colab notebook) or CLOUDFLARE_ACCOUNT_ID + CLOUDFLARE_API_TOKEN.',
    503,
    'none'
  );
}

export async function generatePortraitFromPhoto(input: {
  prompt: string;
  imageBase64: string;
  mimeType: string;
  width?: number;
  height?: number;
}): Promise<GeneratedImageResult> {
  const width = input.width ?? 768;
  const height = input.height ?? 768;
  const provider = getActiveImageProvider();

  if (provider === 'colab') {
    const timeoutMs = canFallbackToCloudflare() ? 26_000 : 48_000;
    try {
      return await callColabEndpoint(
        '/generate-portrait',
        {
          prompt: input.prompt,
          imageBase64: input.imageBase64,
          mimeType: input.mimeType,
          width,
          height,
          steps: 4
        },
        timeoutMs
      );
    } catch (colabError) {
      if (canFallbackToCloudflare()) {
        console.warn(
          '[image-provider] Colab /generate-portrait unavailable; automatically falling back to Cloudflare Workers AI:',
          colabError instanceof Error ? colabError.message : colabError
        );
        return runCloudflarePortrait({ ...input, width, height }, true);
      }
      throw colabError;
    }
  }

  if (provider === 'cloudflare') {
    return runCloudflarePortrait({ ...input, width, height }, false);
  }

  throw new ImageProviderError(
    'No image generation backend is configured. Set COLAB_API_URL (from your Google Colab notebook) or CLOUDFLARE_ACCOUNT_ID + CLOUDFLARE_API_TOKEN.',
    503,
    'none'
  );
}

export async function checkImageProviderHealth(): Promise<{
  provider: ImageProviderKind;
  fallbackProvider: ImageProviderKind;
  effectiveProvider: ImageProviderKind;
  configured: boolean;
  colab?: {
    reachable: boolean;
    latencyMs: number;
    gpu?: string;
    model?: string;
    queueDepth?: number;
    imagesGenerated?: number;
    error?: string;
  };
}> {
  const provider = getActiveImageProvider();
  const fallbackProvider: ImageProviderKind = provider === 'colab' && canFallbackToCloudflare() ? 'cloudflare' : 'none';

  if (provider !== 'colab') {
    return {
      provider,
      fallbackProvider: 'none',
      effectiveProvider: provider,
      configured: provider !== 'none'
    };
  }

  const cfg = getColabConfig()!;
  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8_000);
  try {
    const res = await fetch(`${cfg.baseUrl}/health`, {
      method: 'GET',
      headers: buildColabHeaders(cfg.token),
      cache: 'no-store',
      signal: controller.signal
    });
    const latencyMs = Date.now() - started;
    if (!res.ok) {
      return {
        provider: 'colab',
        fallbackProvider,
        effectiveProvider: fallbackProvider !== 'none' ? fallbackProvider : 'none',
        configured: true,
        colab: { reachable: false, latencyMs, error: `HTTP ${res.status}` }
      };
    }
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    colabOfflineUntil = 0;
    return {
      provider: 'colab',
      fallbackProvider,
      effectiveProvider: 'colab',
      configured: true,
      colab: {
        reachable: true,
        latencyMs,
        gpu: typeof data.gpu === 'string' ? data.gpu : undefined,
        model: typeof data.model === 'string' ? data.model : undefined,
        queueDepth: typeof data.queueDepth === 'number' ? data.queueDepth : undefined,
        imagesGenerated: typeof data.imagesGenerated === 'number' ? data.imagesGenerated : undefined
      }
    };
  } catch (error) {
    return {
      provider: 'colab',
      fallbackProvider,
      effectiveProvider: fallbackProvider !== 'none' ? fallbackProvider : 'none',
      configured: true,
      colab: {
        reachable: false,
        latencyMs: Date.now() - started,
        error: error instanceof Error ? error.message : 'Could not reach Colab tunnel'
      }
    };
  } finally {
    clearTimeout(timer);
  }
}
