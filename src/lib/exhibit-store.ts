import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { EraId } from './quiz';
import type { ExhibitChapterArt, ExhibitEntry, ExhibitSubmission } from './types';

type StoredExhibitRecord = ExhibitEntry & {
  sessionId: string;
  manageTokenHash: string;
  updatedAt: string;
};

type SupabaseRow = {
  id: string;
  session_id?: string;
  manage_token?: string;
  visitor_name: string;
  era_id: number;
  era_name: string;
  era_period: string;
  persona_title: string;
  goal_title: string;
  goal_phrase: string;
  core_quality: string;
  explanation: string;
  image_url: string;
  image_source: 'ai' | 'demo' | 'unavailable';
  chapter_art: ExhibitChapterArt[] | null;
  approved: boolean;
  approved_at: string;
};

export type ExhibitStorageMode = 'supabase' | 'local';

const MAX_RASTER_DATA_URL_LENGTH = 2_500_000;
const MAX_SVG_DATA_URL_LENGTH = 24_000;
const MAX_LOCAL_ENTRIES = 120;
const RASTER_DATA_URL_RE = /^data:image\/(?:jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/;
const SVG_UTF8_PREFIX = 'data:image/svg+xml;charset=utf-8,';
const UNSAFE_SVG_RE = /<script|javascript:|vbscript:|<foreignobject|<iframe|<embed|<object|\bon[a-z]+\s*=|(?:xlink:)?href\s*=|data:text\/html/i;

export class ExhibitStoreError extends Error {
  status: number;
  constructor(message: string, status = 500) {
    super(message);
    this.name = 'ExhibitStoreError';
    this.status = status;
  }
}

export function isValidExhibitImageUrl(value: string): boolean {
  if (typeof value !== 'string' || !value.length) return false;
  if (value.startsWith(SVG_UTF8_PREFIX)) {
    if (value.length > MAX_SVG_DATA_URL_LENGTH) return false;
    try {
      const decoded = decodeURIComponent(value.slice(SVG_UTF8_PREFIX.length));
      if (!decoded.trim().startsWith('<svg') || !decoded.includes('</svg>')) return false;
      return !UNSAFE_SVG_RE.test(decoded);
    } catch {
      return false;
    }
  }
  return value.length <= MAX_RASTER_DATA_URL_LENGTH && RASTER_DATA_URL_RE.test(value);
}

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function tokensMatch(storedHash: string, candidateToken: string): boolean {
  const candidateHash = hashToken(candidateToken);
  const a = Buffer.from(storedHash, 'utf8');
  const b = Buffer.from(candidateHash, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function toPublicEntry(record: StoredExhibitRecord): ExhibitEntry {
  return {
    id: record.id,
    visitorName: record.visitorName,
    eraId: record.eraId,
    eraName: record.eraName,
    eraPeriod: record.eraPeriod,
    personaTitle: record.personaTitle,
    goalTitle: record.goalTitle,
    goalPhrase: record.goalPhrase,
    coreQuality: record.coreQuality,
    explanation: record.explanation,
    imageUrl: record.imageUrl,
    imageSource: record.imageSource,
    chapterArt: record.chapterArt ?? [],
    approved: true,
    approvedAt: record.approvedAt
  };
}

function rowToPublicEntry(row: SupabaseRow): ExhibitEntry {
  return {
    id: row.id,
    visitorName: row.visitor_name,
    eraId: row.era_id as EraId,
    eraName: row.era_name,
    eraPeriod: row.era_period,
    personaTitle: row.persona_title,
    goalTitle: row.goal_title,
    goalPhrase: row.goal_phrase,
    coreQuality: row.core_quality,
    explanation: row.explanation,
    imageUrl: row.image_url,
    imageSource: row.image_source,
    chapterArt: Array.isArray(row.chapter_art) ? row.chapter_art : [],
    approved: true,
    approvedAt: row.approved_at
  };
}

function classifySupabaseKey(key: string): 'secret' | 'public' {
  if (key.startsWith('sb_secret_')) return 'secret';
  if (key.startsWith('sb_publishable_')) return 'public';
  const parts = key.split('.');
  if (parts.length === 3) {
    try {
      const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as { role?: string };
      if (payload.role === 'service_role') return 'secret';
    } catch {
      /* not a standard JWT */
    }
  }
  return 'public';
}

function resolveSupabaseConfig(): { url: string; key: string; keyType: 'secret' | 'public' } | null {
  const url = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL)?.trim();
  const candidates = [
    process.env.SUPABASE_SECRET_KEY,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    process.env.SUPABASE_SERVICE_KEY,
    process.env.SUPABASE_ANON_KEY,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY
  ]
    .map(value => value?.trim())
    .filter((value): value is string => Boolean(value));

  if (!url || candidates.length === 0) return null;

  const secretKey = candidates.find(candidate => classifySupabaseKey(candidate) === 'secret');
  const key = secretKey ?? candidates[0];
  return { url, key, keyType: classifySupabaseKey(key) };
}

function getSupabaseClient(): { client: SupabaseClient; keyType: 'secret' | 'public' } | null {
  const cfg = resolveSupabaseConfig();
  if (!cfg) return null;
  return {
    client: createClient(cfg.url, cfg.key, { auth: { persistSession: false, autoRefreshToken: false } }),
    keyType: cfg.keyType
  };
}

export function getExhibitStorageMode(): ExhibitStorageMode {
  return resolveSupabaseConfig() ? 'supabase' : 'local';
}

export function getSupabaseAuthKind(): 'secret' | 'public' | 'none' {
  return resolveSupabaseConfig()?.keyType ?? 'none';
}

function formatSupabaseError(action: string, error: { message?: string; code?: string } | null | undefined, keyType: 'secret' | 'public'): string {
  const raw = error?.message || 'unknown error';
  const isRls = error?.code === '42501' || /row-level security/i.test(raw);
  if (isRls) {
    if (keyType === 'public') {
      return `Could not ${action} (${raw}). Server is using a public/anon key instead of a secret/service_role key. Set SUPABASE_SERVICE_ROLE_KEY (or SUPABASE_SECRET_KEY) in your environment variables using the Secret key (sb_secret_...) or legacy service_role key from Supabase → Project Settings → API Keys, then redeploy.`;
    }
    return `Could not ${action} (${raw}). Confirm your Supabase Secret/service_role key is active and supabase/migrations/002_exhibit.sql has been applied.`;
  }
  return `Could not ${action} (${raw}).`;
}

let localStorePath: string | null = null;
let writeQueue: Promise<unknown> = Promise.resolve();

function serializeLocal<T>(task: () => Promise<T>): Promise<T> {
  const run = writeQueue.then(task, task);
  writeQueue = run.catch(() => undefined);
  return run;
}

async function resolveLocalStorePath(): Promise<string> {
  if (localStorePath) return localStorePath;
  const primary = path.join(process.cwd(), '.data', 'exhibit.json');
  try {
    await fs.mkdir(path.dirname(primary), { recursive: true });
    localStorePath = primary;
    return primary;
  } catch {
    const fallback = path.join(os.tmpdir(), 'art-through-you-exhibit.json');
    localStorePath = fallback;
    return fallback;
  }
}

async function readLocalRecords(): Promise<StoredExhibitRecord[]> {
  const filePath = await resolveLocalStorePath();
  try {
    const raw = await fs.readFile(filePath, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as StoredExhibitRecord[]) : [];
  } catch (error) {
    if ((error as NodeJS.ErrnoException)?.code === 'ENOENT') return [];
    return [];
  }
}

async function writeLocalRecords(records: StoredExhibitRecord[]): Promise<void> {
  const filePath = await resolveLocalStorePath();
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  const tempPath = `${filePath}.${crypto.randomUUID()}.tmp`;
  await fs.writeFile(tempPath, JSON.stringify(records, null, 2), 'utf8');
  await fs.rename(tempPath, filePath);
}

export async function listExhibitEntries(eraId?: EraId): Promise<ExhibitEntry[]> {
  const sb = getSupabaseClient();
  if (sb) {
    let query = sb.client
      .from('exhibit_artworks')
      .select('id,visitor_name,era_id,era_name,era_period,persona_title,goal_title,goal_phrase,core_quality,explanation,image_url,image_source,chapter_art,approved,approved_at')
      .eq('approved', true)
      .order('approved_at', { ascending: false })
      .limit(MAX_LOCAL_ENTRIES);
    if (eraId) query = query.eq('era_id', eraId);
    const { data, error } = await query;
    if (error) {
      throw new ExhibitStoreError(formatSupabaseError('load Exhibit artworks from Supabase', error, sb.keyType), 502);
    }
    return (data as SupabaseRow[]).map(rowToPublicEntry);
  }

  const records = await readLocalRecords();
  const filtered = records
    .filter(r => r.approved && (!eraId || r.eraId === eraId))
    .sort((a, b) => new Date(b.approvedAt).getTime() - new Date(a.approvedAt).getTime());
  return filtered.map(toPublicEntry);
}

export async function upsertExhibitEntry(submission: ExhibitSubmission): Promise<ExhibitEntry> {
  if (!submission.approved) {
    throw new ExhibitStoreError('User approval is required before an artwork can be displayed in the Exhibit.', 400);
  }
  if (!isValidExhibitImageUrl(submission.imageUrl)) {
    throw new ExhibitStoreError('The artwork image format is invalid or too large to exhibit.', 400);
  }
  const cleanChapterArt = (submission.chapterArt ?? [])
    .filter(c => isValidExhibitImageUrl(c.imageUrl))
    .slice(0, 5);
  const now = new Date().toISOString();
  const tokenHash = hashToken(submission.manageToken);

  const sb = getSupabaseClient();
  if (sb) {
    const { data: existing, error: fetchError } = await sb.client
      .from('exhibit_artworks')
      .select('id,manage_token,approved_at')
      .eq('session_id', submission.sessionId)
      .maybeSingle();

    if (fetchError) {
      throw new ExhibitStoreError(formatSupabaseError('verify Exhibit entry', fetchError, sb.keyType), 502);
    }

    if (existing) {
      if (!existing.manage_token || !tokensMatch(existing.manage_token, submission.manageToken)) {
        throw new ExhibitStoreError('You are not authorised to modify this Exhibit artwork.', 403);
      }
      const { data: updated, error: updateError } = await sb.client
        .from('exhibit_artworks')
        .update({
          visitor_name: submission.visitorName,
          era_id: submission.eraId,
          era_name: submission.eraName,
          era_period: submission.eraPeriod,
          persona_title: submission.personaTitle,
          goal_title: submission.goalTitle,
          goal_phrase: submission.goalPhrase,
          core_quality: submission.coreQuality,
          explanation: submission.explanation,
          image_url: submission.imageUrl,
          image_source: submission.imageSource,
          chapter_art: cleanChapterArt,
          approved: true,
          updated_at: now
        })
        .eq('id', existing.id)
        .select('id,visitor_name,era_id,era_name,era_period,persona_title,goal_title,goal_phrase,core_quality,explanation,image_url,image_source,chapter_art,approved,approved_at')
        .single();

      if (updateError || !updated) {
        throw new ExhibitStoreError(formatSupabaseError('update Exhibit artwork', updateError, sb.keyType), 502);
      }
      return rowToPublicEntry(updated as SupabaseRow);
    }

    const { data: inserted, error: insertError } = await sb.client
      .from('exhibit_artworks')
      .insert({
        session_id: submission.sessionId,
        manage_token: tokenHash,
        visitor_name: submission.visitorName,
        era_id: submission.eraId,
        era_name: submission.eraName,
        era_period: submission.eraPeriod,
        persona_title: submission.personaTitle,
        goal_title: submission.goalTitle,
        goal_phrase: submission.goalPhrase,
        core_quality: submission.coreQuality,
        explanation: submission.explanation,
        image_url: submission.imageUrl,
        image_source: submission.imageSource,
        chapter_art: cleanChapterArt,
        approved: true,
        approved_at: now,
        updated_at: now
      })
      .select('id,visitor_name,era_id,era_name,era_period,persona_title,goal_title,goal_phrase,core_quality,explanation,image_url,image_source,chapter_art,approved,approved_at')
      .single();

    if (insertError || !inserted) {
      throw new ExhibitStoreError(formatSupabaseError('save Exhibit artwork', insertError, sb.keyType), 502);
    }
    return rowToPublicEntry(inserted as SupabaseRow);
  }

  return serializeLocal(async () => {
    const records = await readLocalRecords();
    const index = records.findIndex(r => r.sessionId === submission.sessionId);

    if (index >= 0) {
      const existing = records[index];
      if (!tokensMatch(existing.manageTokenHash, submission.manageToken)) {
        throw new ExhibitStoreError('You are not authorised to modify this Exhibit artwork.', 403);
      }
      const updated: StoredExhibitRecord = {
        ...existing,
        visitorName: submission.visitorName,
        eraId: submission.eraId,
        eraName: submission.eraName,
        eraPeriod: submission.eraPeriod,
        personaTitle: submission.personaTitle,
        goalTitle: submission.goalTitle,
        goalPhrase: submission.goalPhrase,
        coreQuality: submission.coreQuality,
        explanation: submission.explanation,
        imageUrl: submission.imageUrl,
        imageSource: submission.imageSource,
        chapterArt: cleanChapterArt,
        approved: true,
        updatedAt: now
      };
      records[index] = updated;
      await writeLocalRecords(records);
      return toPublicEntry(updated);
    }

    const created: StoredExhibitRecord = {
      id: crypto.randomUUID(),
      sessionId: submission.sessionId,
      manageTokenHash: tokenHash,
      visitorName: submission.visitorName,
      eraId: submission.eraId,
      eraName: submission.eraName,
      eraPeriod: submission.eraPeriod,
      personaTitle: submission.personaTitle,
      goalTitle: submission.goalTitle,
      goalPhrase: submission.goalPhrase,
      coreQuality: submission.coreQuality,
      explanation: submission.explanation,
      imageUrl: submission.imageUrl,
      imageSource: submission.imageSource,
      chapterArt: cleanChapterArt,
      approved: true,
      approvedAt: now,
      updatedAt: now
    };
    const nextRecords = [created, ...records].slice(0, MAX_LOCAL_ENTRIES);
    await writeLocalRecords(nextRecords);
    return toPublicEntry(created);
  });
}

export async function deleteExhibitEntry(sessionId: string, manageToken: string): Promise<boolean> {
  const sb = getSupabaseClient();
  if (sb) {
    const { data: existing, error: fetchError } = await sb.client
      .from('exhibit_artworks')
      .select('id,manage_token')
      .eq('session_id', sessionId)
      .maybeSingle();

    if (fetchError) {
      throw new ExhibitStoreError(formatSupabaseError('find Exhibit artwork', fetchError, sb.keyType), 502);
    }
    if (!existing) return false;
    if (!existing.manage_token || !tokensMatch(existing.manage_token, manageToken)) {
      throw new ExhibitStoreError('You are not authorised to remove this Exhibit artwork.', 403);
    }
    const { error: deleteError } = await sb.client
      .from('exhibit_artworks')
      .delete()
      .eq('id', existing.id);
    if (deleteError) {
      throw new ExhibitStoreError(formatSupabaseError('remove Exhibit artwork', deleteError, sb.keyType), 502);
    }
    return true;
  }

  return serializeLocal(async () => {
    const records = await readLocalRecords();
    const index = records.findIndex(r => r.sessionId === sessionId);
    if (index < 0) return false;
    if (!tokensMatch(records[index].manageTokenHash, manageToken)) {
      throw new ExhibitStoreError('You are not authorised to remove this Exhibit artwork.', 403);
    }
    records.splice(index, 1);
    await writeLocalRecords(records);
    return true;
  });
}
