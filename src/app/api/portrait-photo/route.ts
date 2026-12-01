import { NextResponse } from 'next/server';
import { z } from 'zod';
import { generateCloudflareImageFromReference } from '@/lib/cloudflare-ai';

export const runtime = 'nodejs';

// Combines the visitor's final portrait prompt with their reference photo so FLUX.2 Klein
// integrates their face directly into the painted scene. The raw photo is never stored.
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

    const generated = await generateCloudflareImageFromReference('@cf/black-forest-labs/flux-2-klein-4b', {
      prompt: `${prompt} Use the supplied photo as the visual identity reference for the central person: keep the same person's exact face, eyes, nose, age, skin tone, hair and recognisable features, seamlessly painted in the artwork's era style and lighting. Clear, well-lit face as the focal point. No text, lettering, numbers, logos, banknotes or watermarks.`,
      imageBase64,
      mimeType,
      width: 768,
      height: 768,
      guidance: 4
    });

    return NextResponse.json(
      { dataUrl: `data:${generated.mimeType || 'image/jpeg'};base64,${generated.image}` },
      { headers: NO_STORE }
    );
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : 'Face-guided portrait generation failed.' },
      { status: 502, headers: NO_STORE }
    );
  }
}
