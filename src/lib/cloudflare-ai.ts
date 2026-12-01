type CloudflareImageResult = { image: string; mimeType: string };

function getCloudflareConfig() {
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID?.trim();
  const apiToken = process.env.CLOUDFLARE_API_TOKEN?.trim();
  if (!accountId || !apiToken) {
    throw new Error('Cloudflare image generation is not configured. Add CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN to the server environment.');
  }
  return { accountId, apiToken };
}

async function parseCloudflareImageResponse(response: Response): Promise<CloudflareImageResult> {
  const contentType = response.headers.get('content-type') || '';

  if (response.ok && contentType.startsWith('image/')) {
    const buffer = Buffer.from(await response.arrayBuffer());
    if (!buffer.length) {
      throw new Error('Cloudflare returned an empty image response.');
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
    throw new Error(`Cloudflare image request failed (${response.status}): ${detail}`);
  }

  const result = (payload.result || payload) as Record<string, unknown>;
  const image = result.image || result.output || result.data;
  if (typeof image !== 'string' || !image.length) {
    throw new Error('Cloudflare returned no generated image.');
  }

  const mimeType = typeof result.mimeType === 'string' && result.mimeType ? result.mimeType : 'image/jpeg';
  return { image, mimeType };
}

export async function generateCloudflareImage(
  model: string,
  input: Record<string, unknown>
): Promise<CloudflareImageResult> {
  const { accountId, apiToken } = getCloudflareConfig();

  const response = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/${model}`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(input),
      cache: 'no-store'
    }
  );

  return parseCloudflareImageResponse(response);
}

export async function generateCloudflareImageFromReference(
  model: string,
  input: { prompt: string; imageBase64: string; mimeType: string; width: number; height: number; guidance?: number }
): Promise<CloudflareImageResult> {
  const { accountId, apiToken } = getCloudflareConfig();

  const ext = input.mimeType === 'image/png' ? 'png' : input.mimeType === 'image/webp' ? 'webp' : 'jpg';
  const imageBytes = Buffer.from(input.imageBase64, 'base64');
  const form = new FormData();
  form.append('prompt', input.prompt);
  form.append('input_image_0', new Blob([imageBytes], { type: input.mimeType }), `portrait.${ext}`);
  form.append('width', String(input.width));
  form.append('height', String(input.height));
  if (input.guidance !== undefined) form.append('guidance', String(input.guidance));

  const response = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/${model}`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiToken}` },
      body: form,
      cache: 'no-store'
    }
  );

  return parseCloudflareImageResponse(response);
}
