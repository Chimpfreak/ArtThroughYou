import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ImageProviderError, generatePortraitFromPhoto } from '@/lib/image-provider';

export const runtime = 'nodejs';
export const maxDuration = 60;

// Uses FLUX.2 Klein 4B (on your linked Google Colab GPU, or Cloudflare Workers AI fallback)
// to AI-edit and repaint the visitor from their reference photo directly into the final era artwork.
// The raw photo stays in memory and is never saved.
const schema = z.object({
  prompt: z.string().min(10).max(4000),
  photo: z.string().max(12_000_000).regex(/^data:image\/(?:png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/)
});

const NO_STORE = { 'Cache-Control': 'no-store' };

export async function POST(req: Request) {
  try {
    const raw = await req.json();
    const parsed = schema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid portrait photo request.' },
        { status: 400, headers: NO_STORE }
      );
    }

    const { prompt, photo } = parsed.data;
    const commaIdx = photo.indexOf(',');
    const semiIdx = photo.indexOf(';');
    const mimeType = photo.slice(5, semiIdx) === 'image/jpg' ? 'image/jpeg' : photo.slice(5, semiIdx);
    const imageBase64 = photo.slice(commaIdx + 1);

    const editPrompt = [
      `AI-edit and transform the person from the reference photo into a completely new painted artwork: ${prompt}`,
      'Preserve the exact facial identity, eyes, nose, jawline, age, skin tone and hair of the person in the reference photo so they are unmistakably recognisable, while fully re-painting their attire, lighting, pose and surroundings into the era artwork scene.',
      'Completely replace the original photograph background and everyday clothing with the new painted setting. No raw photo cutout, no borders, no text, no numbers, no logos, no watermarks.'
    ].join(' ');

    const generated = await generatePortraitFromPhoto({
      prompt: editPrompt,
      imageBase64,
      mimeType,
      width: 768,
      height: 768
    });

    return NextResponse.json(
      {
        dataUrl: `data:${generated.mimeType || 'image/jpeg'};base64,${generated.image}`,
        provider: generated.provider,
        model: generated.model
      },
      { headers: NO_STORE }
    );
  } catch (e) {
    const status = e instanceof ImageProviderError ? e.status : 502;
    return NextResponse.json(
      { error: e instanceof Error ? e.message : 'AI face portrait generation failed.' },
      { status, headers: NO_STORE }
    );
  }
}
