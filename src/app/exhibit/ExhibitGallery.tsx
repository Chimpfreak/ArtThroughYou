'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ERAS } from '@/lib/eras';
import { FAB_HOME } from '@/lib/fab-products';
import { ERA_COLOURS } from '@/lib/fallback-art';
import type { EraId } from '@/lib/quiz';
import type { ExhibitEntry, PortraitSession } from '@/lib/types';

const STORAGE_KEY = 'fab-five-eras-of-money';

function formatDate(iso: string) {
  try {
    return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(iso));
  } catch {
    return '';
  }
}

export default function ExhibitGallery({
  initialEntries,
  initialError
}: {
  initialEntries: ExhibitEntry[];
  initialError?: string;
}) {
  const [entries, setEntries] = useState<ExhibitEntry[]>(initialEntries);
  const [selectedEra, setSelectedEra] = useState<EraId | 'all'>('all');
  const [localSession, setLocalSession] = useState<PortraitSession | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [notice, setNotice] = useState(initialError || '');

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) setLocalSession(JSON.parse(raw) as PortraitSession);
    } catch {
      /* storage unavailable */
    }
  }, []);

  const refreshEntries = useCallback(async () => {
    setRefreshing(true);
    try {
      const res = await fetch('/api/exhibit', { cache: 'no-store' });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error || 'Could not refresh the Exhibit.');
      if (Array.isArray(data?.entries)) setEntries(data.entries as ExhibitEntry[]);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Could not refresh the Exhibit.');
    } finally {
      setRefreshing(false);
    }
  }, []);

  const eraCounts = useMemo(() => {
    const counts: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    for (const entry of entries) counts[entry.eraId] = (counts[entry.eraId] || 0) + 1;
    return counts;
  }, [entries]);

  const totalImages = useMemo(
    () => entries.reduce((sum, entry) => sum + 1 + entry.chapterArt.length, 0),
    [entries]
  );

  const filteredEntries = useMemo(
    () => selectedEra === 'all' ? entries : entries.filter(e => e.eraId === selectedEra),
    [entries, selectedEra]
  );

  const removeOwnEntry = async (entry: ExhibitEntry) => {
    if (!localSession || localSession.exhibitEntryId !== entry.id || !localSession.manageToken) return;
    setRemovingId(entry.id);
    try {
      const res = await fetch('/api/exhibit', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId: localSession.id, manageToken: localSession.manageToken })
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error || 'Could not remove your artworks from the Exhibit.');

      setEntries(cur => cur.filter(e => e.id !== entry.id));
      const updatedSession: PortraitSession = {
        ...localSession,
        exhibitApproved: false,
        exhibitEntryId: undefined,
        exhibitPublishedUrl: undefined
      };
      setLocalSession(updatedSession);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(updatedSession));
      } catch {
        /* storage unavailable */
      }
      setNotice('Your artworks have been removed from the Exhibit.');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Could not remove your artworks right now.');
    } finally {
      setRemovingId(null);
    }
  };

  const primaryCta = localSession?.completed
    ? localSession.exhibitApproved
      ? { href: '/?view=portrait', label: 'Return to your money story' }
      : { href: '/?view=portrait#exhibit-approval', label: 'Approve & exhibit your artworks' }
    : { href: '/', label: 'Discover your money story' };

  const activeEraObj = selectedEra === 'all' ? null : ERAS[selectedEra - 1];

  return (
    <main className="app-shell">
      <header className="topbar">
        <Link className="brand" href="/">
          <span className="brand-mark">FAB</span>
          <span>FIVE ERAS OF MONEY</span>
        </Link>
        <div className="top-right">
          <nav className="top-nav" aria-label="Primary">
            <Link className="nav-link" href="/">THE JOURNEY</Link>
            <Link className="nav-link is-active" href="/exhibit" aria-current="page">EXHIBIT</Link>
          </nav>
          <span className="edition">A MONEY STORY FOR FAB CUSTOMERS</span>
          <span className="prototype-tag" title="Concept prototype pending FAB review">PROTOTYPE</span>
        </div>
      </header>

      <section className="exhibit-hero">
        <div className="exhibit-hero-copy">
          <p className="eyebrow">THE PUBLIC EXHIBIT · VISITOR ARTWORKS</p>
          <h1 className="balance">
            Futures painted<br /><em>by every visitor.</em>
          </h1>
          <p className="exhibit-lede">
            Each visitor&apos;s painted future and all five era artworks are displayed directly below with their
            approval, together with the story of how their choices shaped every piece.
          </p>
        </div>

        <aside className="exhibit-plaque" aria-label="Exhibition summary">
          <div className="exhibit-plaque-top">
            <span>GALLERY ARCHIVE</span>
            <button
              type="button"
              id="exhibit-refresh-btn"
              className="inline-link exhibit-refresh"
              onClick={() => void refreshEntries()}
              disabled={refreshing}
            >
              {refreshing ? 'REFRESHING…' : 'REFRESH ↻'}
            </button>
          </div>
          <div className="exhibit-plaque-stat">
            <strong>{String(entries.length).padStart(2, '0')}</strong>
            <span>
              {entries.length === 1 ? 'VISITOR SHOWCASE' : 'VISITOR SHOWCASES'}
              {totalImages > 0 ? ` · ${totalImages} ARTWORKS` : ''}
            </span>
          </div>
          <p className="exhibit-plaque-note">
            Every collection appears here only after a visitor ticks the approval box on their results page.
          </p>
          <Link className="primary-button exhibit-plaque-cta" href={primaryCta.href}>
            {primaryCta.label} <span>↗</span>
          </Link>
        </aside>
      </section>

      <section className="exhibit-gallery-section" aria-label="Exhibited artworks">
        <div className="exhibit-filters" role="tablist" aria-label="Filter visitor collections by matched era">
          <button
            type="button"
            role="tab"
            id="exhibit-filter-all"
            aria-selected={selectedEra === 'all'}
            className={`exhibit-filter ${selectedEra === 'all' ? 'is-active' : ''}`}
            onClick={() => setSelectedEra('all')}
          >
            <span>All eras</span>
            <small>{entries.length}</small>
          </button>
          {ERAS.map(era => (
            <button
              type="button"
              role="tab"
              key={era.id}
              id={`exhibit-filter-era-${era.id}`}
              aria-selected={selectedEra === era.id}
              className={`exhibit-filter ${selectedEra === era.id ? 'is-active' : ''}`}
              onClick={() => setSelectedEra(era.id as EraId)}
            >
              <i className="exhibit-era-dot" style={{ background: ERA_COLOURS[era.id - 1] }} aria-hidden="true" />
              <span>{era.name}</span>
              <small>{eraCounts[era.id] || 0}</small>
            </button>
          ))}
        </div>

        {filteredEntries.length === 0 ? (
          <div className="exhibit-empty">
            <div className="exhibit-empty-plinth" aria-hidden="true">
              <div className="exhibit-empty-inner">◎</div>
            </div>
            <p className="eyebrow">{entries.length === 0 ? 'OPENING WALL' : `ERA 0${selectedEra}`}</p>
            <h2>
              {entries.length === 0
                ? 'The gallery wall awaits its first collection.'
                : `No approved collections from ${activeEraObj?.name} yet.`}
            </h2>
            <p>
              {entries.length === 0
                ? 'Complete the five-era journey and tick the Exhibit approval box beneath your painted future to display your main artwork and all five era artworks here.'
                : 'Try viewing all eras, or take the journey to see which era reflects your money story.'}
            </p>
            <div className="exhibit-empty-actions">
              {entries.length > 0 ? (
                <button type="button" className="primary-button" onClick={() => setSelectedEra('all')}>
                  Show all eras <span>↗</span>
                </button>
              ) : (
                <Link className="primary-button" href={primaryCta.href}>
                  {primaryCta.label} <span>↗</span>
                </Link>
              )}
            </div>
          </div>
        ) : (
          <div className="exhibit-showcases">
            {filteredEntries.map((entry, index) => {
              const catalogNo = String(filteredEntries.length - index).padStart(2, '0');
              const isOwn = Boolean(localSession?.exhibitEntryId && localSession.exhibitEntryId === entry.id);
              const eraColor = ERA_COLOURS[entry.eraId - 1] || '#1d4fa3';

              return (
                <article className="exhibit-showcase" key={entry.id}>
                  <div className="exhibit-showcase-main">
                    <figure className="exhibit-frame exhibit-featured-frame">
                      <div className="frame-top">
                        <span>NO. {catalogNo} — {entry.visitorName.toUpperCase()}</span>
                        <span>{entry.eraName.toUpperCase()}</span>
                      </div>
                      <div className="exhibit-canvas">
                        <img
                          src={entry.imageUrl}
                          alt={`${entry.goalTitle}, painted for ${entry.visitorName} in the style of ${entry.eraName}`}
                          loading="lazy"
                        />
                        {isOwn && <span className="exhibit-own-badge">YOUR ARTWORK</span>}
                      </div>
                      <figcaption className="frame-bottom">
                        <span>{entry.goalTitle.toUpperCase()}</span>
                        <span>{entry.imageSource === 'ai' ? entry.eraPeriod.toUpperCase() : 'PREVIEW'}</span>
                      </figcaption>
                    </figure>

                    <div className="exhibit-showcase-placard">
                      <div className="exhibit-showcase-meta-row">
                        <span className="exhibit-era-rule" style={{ background: eraColor }} aria-hidden="true" />
                        <p className="eyebrow">
                          EXHIBITION NO. {catalogNo}
                          {entry.approvedAt ? ` · EXHIBITED ${formatDate(entry.approvedAt).toUpperCase()}` : ''}
                        </p>
                      </div>

                      <h2>{entry.goalTitle}</h2>
                      <p className="exhibit-showcase-by">
                        Painted for <em>{entry.visitorName}</em>
                      </p>

                      <dl className="exhibit-showcase-dl">
                        <div>
                          <dt>Money persona</dt>
                          <dd>{entry.personaTitle}</dd>
                        </div>
                        <div>
                          <dt>Matched era</dt>
                          <dd>{entry.eraName}</dd>
                        </div>
                        <div>
                          <dt>Strongest quality</dt>
                          <dd>{entry.coreQuality}</dd>
                        </div>
                      </dl>

                      <div className="exhibit-showcase-story">
                        <span>HOW THEIR CHOICES SHAPED IT</span>
                        <p>{entry.explanation}</p>
                      </div>

                      {isOwn && localSession?.manageToken && (
                        <div className="exhibit-showcase-owner-bar">
                          <span>Displayed with your approval</span>
                          <button
                            type="button"
                            id="exhibit-remove-own-btn"
                            className="exhibit-remove-btn"
                            onClick={() => void removeOwnEntry(entry)}
                            disabled={removingId === entry.id}
                          >
                            {removingId === entry.id ? 'Removing…' : 'Remove my artworks from Exhibit'}
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {entry.chapterArt.length > 0 && (
                    <div className="exhibit-showcase-chapters">
                      <div className="exhibit-chapters-head">
                        <span>FIVE ERAS JOURNEY · {entry.visitorName.toUpperCase()}&apos;S CHAPTER ARTWORKS</span>
                        <span>{entry.chapterArt.length} OF 5 ERAS DISPLAYED</span>
                      </div>
                      <div className="exhibit-chapters-grid">
                        {entry.chapterArt.map((ch, chIdx) => (
                          <figure className="exhibit-chapter-card" key={`${entry.id}-era-${ch.eraId}-${chIdx}`}>
                            <div className="exhibit-chapter-frame">
                              <div className="frame-top">
                                <span>0{ch.eraId}</span>
                                <span>{ch.imageSource === 'ai' ? ch.eraName.toUpperCase() : 'PREVIEW'}</span>
                              </div>
                              <div className="exhibit-chapter-canvas">
                                <img
                                  src={ch.imageUrl}
                                  alt={`${entry.visitorName} — ${ch.eraName}: ${ch.choiceTitle}`}
                                  loading="lazy"
                                />
                              </div>
                            </div>
                            <figcaption className="exhibit-chapter-caption">
                              <span className="exhibit-chapter-era">
                                <i className="exhibit-era-dot" style={{ background: ERA_COLOURS[ch.eraId - 1] }} aria-hidden="true" />
                                0{ch.eraId} · {ch.eraName}
                              </span>
                              <h3>{ch.choiceTitle}</h3>
                              <p>{ch.reflection}</p>
                            </figcaption>
                          </figure>
                        ))}
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      {notice && (
        <div className="toast" role="status">
          <span>✳</span>
          {notice}
          <button type="button" onClick={() => setNotice('')} aria-label="Dismiss">×</button>
        </div>
      )}

      <footer className="footer">
        <Link className="brand" href="/">
          <span className="brand-mark">FAB</span>
          <span>FIVE ERAS OF MONEY</span>
        </Link>
        <span>CONCEPT PROTOTYPE · PENDING FAB REVIEW</span>
        <div className="footer-links">
          <Link className="footer-link" href="/">THE JOURNEY</Link>
          <a className="footer-link" href={FAB_HOME} target="_blank" rel="noreferrer">BANKFAB.COM ↗</a>
        </div>
      </footer>
    </main>
  );
}
