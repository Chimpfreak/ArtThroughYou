import { NextResponse } from 'next/server';
import { z } from 'zod';
import { CloudflareAIError, generateCloudflareImage } from '@/lib/cloudflare-ai';

export const runtime = 'nodejs';
export const maxDuration = 60;

const schema = z.object({ prompt: z.string().min(10).max(4000) });

/** FLUX.1 schnell enforces a 2,048-character prompt ceiling on Cloudflare Workers AI. */
const MAX_SCHNELL_PROMPT_CHARS = 2000;

export async function POST(req: Request) {
  try {
    const parsed = schema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid artwork prompt.' },
        { status: 400, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const fullPrompt = `Create a museum-quality personal artwork based on this art direction: ${parsed.data.prompt}. Make the image visually coherent, richly detailed and appropriate to its historical art movement. No text, lettering, logos or watermark-like graphics.`;
    const clampedPrompt = fullPrompt.length > MAX_SCHNELL_PROMPT_CHARS
      ? fullPrompt.slice(0, MAX_SCHNELL_PROMPT_CHARS)
      : fullPrompt;

    const generated = await generateCloudflareImage(
      '@cf/black-forest-labs/flux-1-schnell',
      {
        prompt: clampedPrompt,
        steps: 4
      }
    );
    return NextResponse.json(
      { dataUrl: `data:${generated.mimeType || 'image/jpeg'};base64,${generated.image}` },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (e) {
    const status = e instanceof CloudflareAIError ? e.status : 502;
    return NextResponse.json(
      { error: e instanceof Error ? e.message : 'Image generation failed' },
      { status, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
