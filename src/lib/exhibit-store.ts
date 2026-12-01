import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { EraId } from './quiz';
import type { ExhibitChapterArt, ExhibitEntry, ExhibitEraCounts, ExhibitPageResult, ExhibitSubmission } from './types';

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

export const DEFAULT_EXHIBIT_PAGE_SIZE = 10;
export const MAX_EXHIBIT_PAGE_SIZE = 24;

const MAX_RASTER_DATA_URL_LENGTH = 2_500_000;
const MAX_SVG_DATA_URL_LENGTH = 24_000;
const MAX_LOCAL_ENTRIES = 1000;
const EXHIBIT_STORAGE_BUCKET = 'exhibit-artworks';
const ERA_COUNTS_CACHE_TTL_MS = 5_000;
const ERA_IDS: readonly EraId[] = [1, 2, 3, 4, 5];
const RASTER_DATA_URL_RE = /^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/;
const LOCAL_MEDIA_URL_RE = /^\/api\/exhibit\/media\/([a-zA-Z0-9_-]{1,80})\/([a-zA-Z0-9_-]{1,80}\.(?:jpg|png|webp))$/;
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

function getConfiguredSupabaseOrigin(): string | null {
  const url = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL)?.trim();
  if (!url) return null;
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
}

function isSupabaseExhibitStorageUrl(value: string): boolean {
  const origin = getConfiguredSupabaseOrigin();
  if (!origin || !value.startsWith(`${origin}/storage/v1/object/public/${EXHIBIT_STORAGE_BUCKET}/`)) {
    return false;
  }
  return value.length <= 1024 && !/\s/.test(value);
}

function extractStorageObjectPath(url: string): string | null {
  const marker = `/storage/v1/object/public/${EXHIBIT_STORAGE_BUCKET}/`;
  const idx = url.indexOf(marker);
  if (idx < 0) return null;
  const rel = url.slice(idx + marker.length).split('?')[0];
  return rel ? decodeURIComponent(rel) : null;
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
  if (isSupabaseExhibitStorageUrl(value)) return true;
  if (LOCAL_MEDIA_URL_RE.test(value)) return true;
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

function emptyEraCounts(): ExhibitEraCounts {
  return { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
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

function getSupabaseClient(): { client: SupabaseClient; url: string; keyType: 'secret' | 'public' } | null {
  const cfg = resolveSupabaseConfig();
  if (!cfg) return null;
  return {
    client: createClient(cfg.url, cfg.key, { auth: { persistSession: false, autoRefreshToken: false } }),
    url: cfg.url,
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

// Auto-provision the public Supabase Storage bucket once per server process so raster artworks
// are served directly from Supabase's CDN instead of bloating Postgres rows or Vercel responses.
let bucketReadyUrl: string | null = null;
let bucketInitPromise: Promise<boolean> | null = null;

async function ensureExhibitStorageBucket(client: SupabaseClient, url: string, keyType: 'secret' | 'public'): Promise<boolean> {
  if (keyType !== 'secret') return false;
  if (bucketReadyUrl === url) return true;
  if (bucketInitPromise) return bucketInitPromise;

  bucketInitPromise = (async () => {
    try {
      const { error } = await client.storage.createBucket(EXHIBIT_STORAGE_BUCKET, {
        public: true,
        fileSizeLimit: 3 * 1024 * 1024,
        allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml']
      });
      if (!error || /already\s+exists|duplicate/i.test(error.message || '')) {
        bucketReadyUrl = url;
        return true;
      }
      return false;
    } catch {
      return false;
    } finally {
      bucketInitPromise = null;
    }
  })();

  return bucketInitPromise;
}

// Short-lived single-flight era-count cache so bursts of 500 concurrent readers don't fan out
// into thousands of redundant Postgres HEAD queries. Invalidated immediately on write/delete.
let supabaseCountsCache: { url: string; expiresAt: number; eraCounts: ExhibitEraCounts; total: number } | null = null;
let supabaseCountsInFlight: Promise<{ eraCounts: ExhibitEraCounts; total: number }> | null = null;

function invalidateSupabaseCountsCache(): void {
  supabaseCountsCache = null;
}

async function getSupabaseEraCounts(
  client: SupabaseClient,
  url: string,
  bypassCache = false
): Promise<{ eraCounts: ExhibitEraCounts; total: number }> {
  if (!bypassCache && supabaseCountsCache && supabaseCountsCache.url === url && Date.now() < supabaseCountsCache.expiresAt) {
    return { eraCounts: { ...supabaseCountsCache.eraCounts }, total: supabaseCountsCache.total };
  }
  if (!bypassCache && supabaseCountsInFlight) return supabaseCountsInFlight;

  const task = (async () => {
    const responses = await Promise.all(
      ERA_IDS.map(id =>
        client
          .from('exhibit_artworks')
          .select('id', { count: 'exact', head: true })
          .eq('approved', true)
          .eq('era_id', id)
      )
    );
    const eraCounts = emptyEraCounts();
    let total = 0;
    ERA_IDS.forEach((id, idx) => {
      const count = responses[idx]?.count ?? 0;
      eraCounts[id] = count;
      total += count;
    });
    supabaseCountsCache = { url, expiresAt: Date.now() + ERA_COUNTS_CACHE_TTL_MS, eraCounts, total };
    return { eraCounts: { ...eraCounts }, total };
  })();

  supabaseCountsInFlight = task;
  try {
    return await task;
  } finally {
    if (supabaseCountsInFlight === task) supabaseCountsInFlight = null;
  }
}

function safePathSegment(value: string): string {
  return value.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80) || 'visitor';
}

function decodeRasterDataUrl(dataUrl: string): { bytes: Buffer; contentType: string; ext: 'jpg' | 'png' | 'webp'; digest: string } | null {
  const match = RASTER_DATA_URL_RE.exec(dataUrl);
  if (!match) return null;
  const subtype = match[1] === 'jpg' ? 'jpeg' : match[1];
  const ext = subtype === 'png' ? 'png' : subtype === 'webp' ? 'webp' : 'jpg';
  const bytes = Buffer.from(match[2], 'base64');
  const digest = crypto.createHash('sha256').update(bytes).digest('hex').slice(0, 12);
  return { bytes, contentType: `image/${subtype}`, ext, digest };
}

async function offloadDataUrlToStorage(
  client: SupabaseClient,
  sessionId: string,
  slot: string,
  dataUrl: string
): Promise<string> {
  const decoded = decodeRasterDataUrl(dataUrl);
  if (!decoded) return dataUrl;

  const objectPath = `sessions/${safePathSegment(sessionId)}/${slot}-${decoded.digest}.${decoded.ext}`;
  try {
    const { error } = await client.storage.from(EXHIBIT_STORAGE_BUCKET).upload(objectPath, decoded.bytes, {
      contentType: decoded.contentType,
      cacheControl: '31536000',
      upsert: true
    });
    if (error) return dataUrl;
    const { data } = client.storage.from(EXHIBIT_STORAGE_BUCKET).getPublicUrl(objectPath);
    return data?.publicUrl || dataUrl;
  } catch {
    return dataUrl;
  }
}

async function cleanupStorageUrls(client: SupabaseClient, candidateUrls: string[], keepUrls: Set<string> = new Set()): Promise<void> {
  const paths = candidateUrls
    .filter(url => url && !keepUrls.has(url))
    .map(extractStorageObjectPath)
    .filter((p): p is string => Boolean(p));

  if (paths.length === 0) return;
  try {
    await client.storage.from(EXHIBIT_STORAGE_BUCKET).remove(Array.from(new Set(paths)));
  } catch {
    /* cleanup is best-effort */
  }
}

let localStorePath: string | null = null;
let localMediaDir: string | null = null;
let writeQueue: Promise<unknown> = Promise.resolve();
let localCache: { filePath: string; mtimeMs: number; size: number; records: StoredExhibitRecord[] } | null = null;
let localReadInFlight: Promise<StoredExhibitRecord[]> | null = null;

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
    localMediaDir = path.join(process.cwd(), '.data', 'media');
    return primary;
  } catch {
    const fallback = path.join(os.tmpdir(), 'art-through-you-exhibit.json');
    localStorePath = fallback;
    localMediaDir = path.join(os.tmpdir(), 'art-through-you-media');
    return fallback;
  }
}

async function offloadDataUrlToLocalMedia(sessionId: string, slot: string, dataUrl: string): Promise<string> {
  const decoded = decodeRasterDataUrl(dataUrl);
  if (!decoded) return dataUrl;

  await resolveLocalStorePath();
  if (!localMediaDir) return dataUrl;

  const safeSession = safePathSegment(sessionId);
  const fileName = `${safePathSegment(slot)}-${decoded.digest}.${decoded.ext}`;
  const sessionDir = path.join(/*turbopackIgnore: true*/ localMediaDir, safeSession);
  try {
    await fs.mkdir(sessionDir, { recursive: true });
    await fs.writeFile(path.join(/*turbopackIgnore: true*/ sessionDir, fileName), decoded.bytes);
    return `/api/exhibit/media/${safeSession}/${fileName}`;
  } catch {
    return dataUrl;
  }
}

async function cleanupLocalMediaUrls(candidateUrls: string[], keepUrls: Set<string> = new Set()): Promise<void> {
  await resolveLocalStorePath();
  if (!localMediaDir) return;
  for (const url of candidateUrls) {
    if (!url || keepUrls.has(url)) continue;
    const match = LOCAL_MEDIA_URL_RE.exec(url);
    if (!match) continue;
    try {
      await fs.unlink(path.join(/*turbopackIgnore: true*/ localMediaDir, match[1], match[2]));
    } catch {
      /* file may already be gone */
    }
  }
}

async function readLocalRecords(): Promise<StoredExhibitRecord[]> {
  const filePath = await resolveLocalStorePath();
  try {
    const stat = await fs.stat(filePath);
    if (
      localCache &&
      localCache.filePath === filePath &&
      localCache.mtimeMs === stat.mtimeMs &&
      localCache.size === stat.size
    ) {
      return localCache.records;
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException)?.code === 'ENOENT') {
      localCache = null;
      return [];
    }
    return [];
  }

  if (localReadInFlight) return localReadInFlight;

  const task = (async () => {
    try {
      const stat = await fs.stat(filePath);
      const raw = await fs.readFile(filePath, 'utf8');
      const parsed = JSON.parse(raw);
      const records = Array.isArray(parsed) ? (parsed as StoredExhibitRecord[]) : [];
      localCache = { filePath, mtimeMs: stat.mtimeMs, size: stat.size, records };
      return records;
    } catch {
      localCache = null;
      return [];
    }
  })();

  localReadInFlight = task;
  try {
    return await task;
  } finally {
    if (localReadInFlight === task) localReadInFlight = null;
  }
}

async function writeLocalRecords(records: StoredExhibitRecord[]): Promise<void> {
  const filePath = await resolveLocalStorePath();
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  const tempPath = `${filePath}.${crypto.randomUUID()}.tmp`;
  const payload = JSON.stringify(records);
  await fs.writeFile(tempPath, payload, 'utf8');
  await fs.rename(tempPath, filePath);
  try {
    const stat = await fs.stat(filePath);
    localCache = { filePath, mtimeMs: stat.mtimeMs, size: stat.size, records };
  } catch {
    localCache = null;
  }
}

function clampPagination(limit?: number, offset?: number): { limit: number; offset: number } {
  const safeLimit = Number.isInteger(limit)
    ? Math.min(MAX_EXHIBIT_PAGE_SIZE, Math.max(1, limit!))
    : DEFAULT_EXHIBIT_PAGE_SIZE;
  const safeOffset = Number.isInteger(offset) && offset! > 0 ? offset! : 0;
  return { limit: safeLimit, offset: safeOffset };
}

export async function listExhibitPage(options: {
  eraId?: EraId;
  limit?: number;
  offset?: number;
  fresh?: boolean;
} = {}): Promise<ExhibitPageResult> {
  const { eraId, fresh = false } = options;
  const { limit, offset } = clampPagination(options.limit, options.offset);

  const sb = getSupabaseClient();
  if (sb) {
    let pageQuery = sb.client
      .from('exhibit_artworks')
      .select('id,visitor_name,era_id,era_name,era_period,persona_title,goal_title,goal_phrase,core_quality,explanation,image_url,image_source,chapter_art,approved,approved_at')
      .eq('approved', true)
      .order('approved_at', { ascending: false })
      .range(offset, offset + limit - 1);
    if (eraId) pageQuery = pageQuery.eq('era_id', eraId);

    const [pageRes, counts] = await Promise.all([
      pageQuery,
      getSupabaseEraCounts(sb.client, sb.url, fresh)
    ]);

    if (pageRes.error) {
      throw new ExhibitStoreError(formatSupabaseError('load Exhibit artworks from Supabase', pageRes.error, sb.keyType), 502);
    }

    const entries = (pageRes.data as SupabaseRow[]).map(rowToPublicEntry);
    const filteredTotal = eraId ? counts.eraCounts[eraId] : counts.total;
    return {
      entries,
      total: counts.total,
      filteredTotal,
      eraCounts: counts.eraCounts,
      hasMore: offset + entries.length < filteredTotal,
      offset,
      limit
    };
  }

  const records = await readLocalRecords();
  const approved = records
    .filter(r => r.approved)
    .sort((a, b) => new Date(b.approvedAt).getTime() - new Date(a.approvedAt).getTime());

  const eraCounts = emptyEraCounts();
  for (const record of approved) {
    if (record.eraId >= 1 && record.eraId <= 5) {
      eraCounts[record.eraId] += 1;
    }
  }

  const filtered = eraId ? approved.filter(r => r.eraId === eraId) : approved;
  const entries = filtered.slice(offset, offset + limit).map(toPublicEntry);

  return {
    entries,
    total: approved.length,
    filteredTotal: filtered.length,
    eraCounts,
    hasMore: offset + entries.length < filtered.length,
    offset,
    limit
  };
}

export async function listExhibitEntries(eraId?: EraId): Promise<ExhibitEntry[]> {
  const page = await listExhibitPage({ eraId, limit: DEFAULT_EXHIBIT_PAGE_SIZE, offset: 0 });
  return page.entries;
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
      .select('id,manage_token,approved_at,image_url,chapter_art')
      .eq('session_id', submission.sessionId)
      .maybeSingle();

    if (fetchError) {
      throw new ExhibitStoreError(formatSupabaseError('verify Exhibit entry', fetchError, sb.keyType), 502);
    }

    if (existing && (!existing.manage_token || !tokensMatch(existing.manage_token, submission.manageToken))) {
      throw new ExhibitStoreError('You are not authorised to modify this Exhibit artwork.', 403);
    }

    // Offload raster artworks to Supabase Storage when available so Postgres stays tiny
    // and /api/exhibit responses stay well under Vercel's 4.5 MB limit even at 500+ exhibits.
    let storedImageUrl = submission.imageUrl;
    let storedChapterArt = cleanChapterArt;
    const storageReady = await ensureExhibitStorageBucket(sb.client, sb.url, sb.keyType);
    if (storageReady) {
      const [uploadedMain, ...uploadedChapters] = await Promise.all([
        offloadDataUrlToStorage(sb.client, submission.sessionId, 'portrait', submission.imageUrl),
        ...cleanChapterArt.map(ch =>
          offloadDataUrlToStorage(sb.client, submission.sessionId, `era-${ch.eraId}`, ch.imageUrl)
        )
      ]);
      storedImageUrl = uploadedMain;
      storedChapterArt = cleanChapterArt.map((ch, idx) => ({ ...ch, imageUrl: uploadedChapters[idx] }));
    }

    if (existing) {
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
          image_url: storedImageUrl,
          image_source: submission.imageSource,
          chapter_art: storedChapterArt,
          approved: true,
          updated_at: now
        })
        .eq('id', existing.id)
        .select('id,visitor_name,era_id,era_name,era_period,persona_title,goal_title,goal_phrase,core_quality,explanation,image_url,image_source,chapter_art,approved,approved_at')
        .single();

      if (updateError || !updated) {
        throw new ExhibitStoreError(formatSupabaseError('update Exhibit artwork', updateError, sb.keyType), 502);
      }

      invalidateSupabaseCountsCache();
      if (storageReady) {
        const oldUrls = [
          typeof existing.image_url === 'string' ? existing.image_url : '',
          ...(Array.isArray(existing.chapter_art)
            ? (existing.chapter_art as ExhibitChapterArt[]).map(c => c.imageUrl)
            : [])
        ];
        const keepUrls = new Set([storedImageUrl, ...storedChapterArt.map(c => c.imageUrl)]);
        void cleanupStorageUrls(sb.client, oldUrls, keepUrls);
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
        image_url: storedImageUrl,
        image_source: submission.imageSource,
        chapter_art: storedChapterArt,
        approved: true,
        approved_at: now,
        updated_at: now
      })
      .select('id,visitor_name,era_id,era_name,era_period,persona_title,goal_title,goal_phrase,core_quality,explanation,image_url,image_source,chapter_art,approved,approved_at')
      .single();

    if (insertError || !inserted) {
      throw new ExhibitStoreError(formatSupabaseError('save Exhibit artwork', insertError, sb.keyType), 502);
    }
    invalidateSupabaseCountsCache();
    return rowToPublicEntry(inserted as SupabaseRow);
  }

  return serializeLocal(async () => {
    const records = [...(await readLocalRecords())];
    const index = records.findIndex(r => r.sessionId === submission.sessionId);

    if (index >= 0 && !tokensMatch(records[index].manageTokenHash, submission.manageToken)) {
      throw new ExhibitStoreError('You are not authorised to modify this Exhibit artwork.', 403);
    }

    // Store raster images as separate binary files under .data/media so .data/exhibit.json
    // stays ~1 MB even at 500+ exhibits and mirrors our Supabase Storage CDN architecture.
    const [storedMain, ...storedChapters] = await Promise.all([
      offloadDataUrlToLocalMedia(submission.sessionId, 'portrait', submission.imageUrl),
      ...cleanChapterArt.map(ch => offloadDataUrlToLocalMedia(submission.sessionId, `era-${ch.eraId}`, ch.imageUrl))
    ]);
    const storedChapterArt = cleanChapterArt.map((ch, idx) => ({ ...ch, imageUrl: storedChapters[idx] }));

    if (index >= 0) {
      const existing = records[index];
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
        imageUrl: storedMain,
        imageSource: submission.imageSource,
        chapterArt: storedChapterArt,
        approved: true,
        updatedAt: now
      };
      records[index] = updated;
      await writeLocalRecords(records);
      const oldUrls = [existing.imageUrl, ...(existing.chapterArt ?? []).map(c => c.imageUrl)];
      const keepUrls = new Set([storedMain, ...storedChapterArt.map(c => c.imageUrl)]);
      void cleanupLocalMediaUrls(oldUrls, keepUrls);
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
      imageUrl: storedMain,
      imageSource: submission.imageSource,
      chapterArt: storedChapterArt,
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
      .select('id,manage_token,image_url,chapter_art')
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

    invalidateSupabaseCountsCache();
    const oldUrls = [
      typeof existing.image_url === 'string' ? existing.image_url : '',
      ...(Array.isArray(existing.chapter_art)
        ? (existing.chapter_art as ExhibitChapterArt[]).map(c => c.imageUrl)
        : [])
    ];
    void cleanupStorageUrls(sb.client, oldUrls);
    return true;
  }

  return serializeLocal(async () => {
    const records = [...(await readLocalRecords())];
    const index = records.findIndex(r => r.sessionId === sessionId);
    if (index < 0) return false;
    if (!tokensMatch(records[index].manageTokenHash, manageToken)) {
      throw new ExhibitStoreError('You are not authorised to remove this Exhibit artwork.', 403);
    }
    const [removed] = records.splice(index, 1);
    await writeLocalRecords(records);
    void cleanupLocalMediaUrls([removed.imageUrl, ...(removed.chapterArt ?? []).map(c => c.imageUrl)]);
    return true;
  });
}
