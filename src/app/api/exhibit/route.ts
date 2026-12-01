import { NextResponse } from 'next/server';
import { z } from 'zod';
import {
  DEFAULT_EXHIBIT_PAGE_SIZE,
  ExhibitStoreError,
  MAX_EXHIBIT_PAGE_SIZE,
  deleteExhibitEntry,
  getExhibitStorageMode,
  getSupabaseAuthKind,
  isValidExhibitImageUrl,
  listExhibitPage,
  upsertExhibitEntry
} from '@/lib/exhibit-store';
import type { EraId } from '@/lib/quiz';

export const runtime = 'nodejs';
export const maxDuration = 30;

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
const CDN_CACHE_HEADERS = { 'Cache-Control': 'public, max-age=0, s-maxage=10, stale-while-revalidate=30' };

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const fresh = searchParams.get('fresh') === '1';
    const eraParam = searchParams.get('era');
    let eraId: EraId | undefined;
    if (eraParam !== null && eraParam !== '') {
      const parsed = Number(eraParam);
      if (!Number.isInteger(parsed) || parsed < 1 || parsed > 5) {
        return NextResponse.json({ error: 'Invalid era filter.' }, { status: 400, headers: NO_STORE_HEADERS });
      }
      eraId = parsed as EraId;
    }

    const limitParam = searchParams.get('limit');
    let limit = DEFAULT_EXHIBIT_PAGE_SIZE;
    if (limitParam !== null && limitParam !== '') {
      const parsed = Number(limitParam);
      if (!Number.isInteger(parsed) || parsed < 1 || parsed > MAX_EXHIBIT_PAGE_SIZE) {
        return NextResponse.json(
          { error: `Invalid limit (must be between 1 and ${MAX_EXHIBIT_PAGE_SIZE}).` },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }
      limit = parsed;
    }

    const offsetParam = searchParams.get('offset');
    let offset = 0;
    if (offsetParam !== null && offsetParam !== '') {
      const parsed = Number(offsetParam);
      if (!Number.isInteger(parsed) || parsed < 0 || parsed > 100_000) {
        return NextResponse.json({ error: 'Invalid offset.' }, { status: 400, headers: NO_STORE_HEADERS });
      }
      offset = parsed;
    }

    const page = await listExhibitPage({ eraId, limit, offset, fresh });
    return NextResponse.json(
      { ...page, storage: getExhibitStorageMode(), supabaseAuth: getSupabaseAuthKind() },
      { headers: fresh ? NO_STORE_HEADERS : CDN_CACHE_HEADERS }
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
