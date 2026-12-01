import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { NextResponse } from 'next/server';

export const runtime = 'nodejs';

const SAFE_SESSION_RE = /^[a-zA-Z0-9_-]{1,80}$/;
const SAFE_FILE_RE = /^[a-zA-Z0-9_-]{1,80}\.(jpg|png|webp)$/;

const MIME_BY_EXT: Record<string, string> = {
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp'
};

async function readMediaFile(session: string, file: string): Promise<Buffer | null> {
  const candidates = [
    path.join(/*turbopackIgnore: true*/ process.cwd(), '.data', 'media', session, file),
    path.join(/*turbopackIgnore: true*/ os.tmpdir(), 'art-through-you-media', session, file)
  ];
  for (const candidate of candidates) {
    try {
      return await fs.readFile(/*turbopackIgnore: true*/ candidate);
    } catch {
      /* try next location */
    }
  }
  return null;
}

export async function GET(
  _req: Request,
  context: { params: Promise<{ session: string; file: string }> }
) {
  const { session, file } = await context.params;
  if (!SAFE_SESSION_RE.test(session) || !SAFE_FILE_RE.test(file)) {
    return NextResponse.json({ error: 'Invalid media path.' }, { status: 400 });
  }

  const bytes = await readMediaFile(session, file);
  if (!bytes) {
    return NextResponse.json({ error: 'Artwork not found.' }, { status: 404 });
  }

  const ext = file.slice(file.lastIndexOf('.') + 1);
  return new NextResponse(new Uint8Array(bytes), {
    status: 200,
    headers: {
      'Content-Type': MIME_BY_EXT[ext] || 'image/jpeg',
      'Cache-Control': 'public, max-age=31536000, immutable'
    }
  });
}
