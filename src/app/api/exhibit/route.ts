import { NextResponse } from 'next/server';
import { z } from 'zod';
import {
  ExhibitStoreError,
  deleteExhibitEntry,
  getExhibitStorageMode,
  getSupabaseAuthKind,
  isValidExhibitImageUrl,
  listExhibitEntries,
  upsertExhibitEntry
} from '@/lib/exhibit-store';
import type { EraId } from '@/lib/quiz';

const eraIdSchema = z.union([
  z.literal(1),
  z.literal(2),
  z.literal(3),
  z.literal(4),
  z.literal(5)
]);

const chapterArtSchema = z.object({
  eraId: eraIdSchema,
  eraName: z.string().trim().min(1).max(120),
  choiceTitle: z.string().trim().min(1).max(120),
  reflection: z.string().trim().min(1).max(300),
  imageUrl: z.string().refine(isValidExhibitImageUrl, 'Invalid chapter artwork image format'),
  imageSource: z.enum(['ai', 'demo', 'unavailable']).optional()
});

const submissionSchema = z.object({
  sessionId: z.string().trim().min(4).max(120),
  manageToken: z.string().trim().min(8).max(160),
  visitorName: z.string().trim().min(1).max(40),
  eraId: eraIdSchema,
  eraName: z.string().trim().min(1).max(120),
  eraPeriod: z.string().trim().min(1).max(120),
  personaTitle: z.string().trim().min(1).max(120),
  goalTitle: z.string().trim().min(1).max(160),
  goalPhrase: z.string().trim().min(1).max(160),
  coreQuality: z.string().trim().min(1).max(80),
  explanation: z.string().trim().min(1).max(2000),
  imageUrl: z.string().refine(isValidExhibitImageUrl, 'Invalid artwork image format'),
  imageSource: z.enum(['ai', 'demo', 'unavailable']),
  chapterArt: z.array(chapterArtSchema).max(5).optional(),
  approved: z.literal(true)
});

const deleteSchema = z.object({
  sessionId: z.string().trim().min(4).max(120),
  manageToken: z.string().trim().min(8).max(160)
});

const NO_STORE_HEADERS = { 'Cache-Control': 'no-store' };

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const eraParam = searchParams.get('era');
    let eraId: EraId | undefined;
    if (eraParam !== null && eraParam !== '') {
      const parsed = Number(eraParam);
      if (!Number.isInteger(parsed) || parsed < 1 || parsed > 5) {
        return NextResponse.json({ error: 'Invalid era filter.' }, { status: 400, headers: NO_STORE_HEADERS });
      }
      eraId = parsed as EraId;
    }

    const entries = await listExhibitEntries(eraId);
    return NextResponse.json(
      { entries, total: entries.length, storage: getExhibitStorageMode(), supabaseAuth: getSupabaseAuthKind() },
      { headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    const status = error instanceof ExhibitStoreError ? error.status : 500;
    const message = error instanceof Error ? error.message : 'Could not load Exhibit artworks.';
    return NextResponse.json({ error: message }, { status, headers: NO_STORE_HEADERS });
  }
}

export async function POST(req: Request) {
  try {
    const raw = await req.json();
    const parsed = submissionSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid Exhibit submission.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const entry = await upsertExhibitEntry(parsed.data);
    return NextResponse.json(
      { entry, storage: getExhibitStorageMode() },
      { status: 201, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    const status = error instanceof ExhibitStoreError ? error.status : 500;
    const message = error instanceof Error ? error.message : 'Could not publish artwork to Exhibit.';
    return NextResponse.json({ error: message }, { status, headers: NO_STORE_HEADERS });
  }
}

export async function DELETE(req: Request) {
  try {
    const raw = await req.json();
    const parsed = deleteSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid Exhibit removal request.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const removed = await deleteExhibitEntry(parsed.data.sessionId, parsed.data.manageToken);
    return NextResponse.json({ removed }, { headers: NO_STORE_HEADERS });
  } catch (error) {
    const status = error instanceof ExhibitStoreError ? error.status : 500;
    const message = error instanceof Error ? error.message : 'Could not remove artwork from Exhibit.';
    return NextResponse.json({ error: message }, { status, headers: NO_STORE_HEADERS });
  }
}
