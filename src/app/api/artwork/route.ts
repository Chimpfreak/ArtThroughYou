import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ImageProviderError, generateArtworkImage } from '@/lib/image-provider';

export const runtime = 'nodejs';
export const maxDuration = 60;

const schema = z.object({
  prompt: z.string().min(10).max(4000),
  kind: z.enum(['chapter', 'portrait']).optional()
});

export async function POST(req: Request) {
  try {
    const parsed = schema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid artwork prompt.' },
        { status: 400, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const generated = await generateArtworkImage({
      prompt: parsed.data.prompt,
      kind: parsed.data.kind ?? 'portrait'
    });
    return NextResponse.json(
      {
        dataUrl: `data:${generated.mimeType || 'image/jpeg'};base64,${generated.image}`,
        provider: generated.provider,
        model: generated.model
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (e) {
    const status = e instanceof ImageProviderError ? e.status : 502;
    return NextResponse.json(
      { error: e instanceof Error ? e.message : 'Image generation failed' },
      { status, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
