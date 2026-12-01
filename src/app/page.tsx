'use client';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ERAS } from '@/lib/eras';
import { ARCHETYPES, CHAPTERS, CHAPTER_DIMENSIONS, FINAL_QUESTION, GOALS, QUALITIES, QUALITY_LABELS, STEPS, buildProfile, chapterArtPrompt, chapterKey, chosenGoal, madeChoices, portraitDetails, rankEras, type CharacterProfile, type EraId } from '@/lib/quiz';
import { FAB_DISCLAIMER, FAB_HOME, PRODUCT_MATCHES } from '@/lib/fab-products';
import { BrandLogo, SponsorBadge } from '@/components/BrandChrome';
import { VisitorPhotoPicker } from '@/components/VisitorPhotoPicker';
import { COLLECTION_MARKS, makeFallbackChapterArt, makeFallbackPortrait } from '@/lib/fallback-art';
import { prepareExhibitImage } from '@/lib/image-utils';
import type { ExhibitChapterArt, ExhibitEntry, PortraitSession } from '@/lib/types';

const STORAGE_KEY = 'fab-five-eras-of-money';
const ERA_GLYPHS = ['✳', '◈', '⌁', '〰', '✧'];

const uid = () => typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `portrait-${Date.now()}`;
/** Stable per-session shuffle, so answer positions don't give away which era they lean towards. */
const optionRank = (seed: string, optionId: string) => { let h = 2166136261; for (const ch of `${seed}:${optionId}`) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13; return h >>> 0; };

/** An era name for use mid-sentence: "The Pearling Era" → "the Pearling Era". */
const midSentence = (eraName: string) => eraName.replace(/^(The|A) /, m => m.toLowerCase());

const sourceLink = (source: string) => source.split(': https://')[1] ? 'https://' + source.split(': https://')[1] : source;

const HOW_STEPS = [
  { title: 'Travel', description: 'Make one decision in each of five eras of money, then a sixth about your own goals.' },
  { title: 'Discover', description: 'Your choices build a money profile and reveal the persona that reflects you.' },
  { title: 'Step in', description: 'Add your photo to place your own face inside your painted future, and explore FAB products that may suit you.' }
];

type View = 'home' | 'intro' | 'quiz' | 'results' | 'portrait';

export default function Home() {
  const [session, setSession] = useState<PortraitSession | null>(null);
  /** Optional visitor face photo for AI face-editing into the final artwork. Held in memory only; never saved. */
  const [photo, setPhoto] = useState('');
  const [name, setName] = useState('');
  const [view, setView] = useState<View>('home');
  const [notice, setNotice] = useState('');
  /** AI images are on unless the page is opened with ?demo (for presentations without image generation). */
  const [aiMode, setAiMode] = useState(true);
  useEffect(() => { if (new URLSearchParams(window.location.search).has('demo')) setAiMode(false); }, []);
  const [generating, setGenerating] = useState(false);
  const [portraitError, setPortraitError] = useState('');
  const [exhibitSaving, setExhibitSaving] = useState(false);
  const [exhibitError, setExhibitError] = useState('');
  const [exhibitPreview, setExhibitPreview] = useState<ExhibitEntry[]>([]);
  const [exhibitTotal, setExhibitTotal] = useState(0);
  const syncedChapterSigRef = useRef('');
  const exhibitSyncInFlightRef = useRef(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as PortraitSession;
        const s: PortraitSession = parsed.manageToken ? parsed : { ...parsed, manageToken: uid() };
        setSession(s); setName(s.name);
        const params = new URLSearchParams(window.location.search);
        if (params.get('view') === 'portrait' && s.completed) {
          setView('portrait');
          if (window.location.hash === '#exhibit-approval') {
            window.setTimeout(() => {
              document.getElementById('exhibit-approval')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }, 120);
          }
        }
      }
    } catch { try { localStorage.removeItem(STORAGE_KEY); } catch { /* storage unavailable */ } }
  }, []);
  useEffect(() => {
    if (!session) return;
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(session)); }
    catch {
      // Images can exceed the storage quota; keep the journey itself and drop the collection artworks.
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...session, chapterArt: undefined })); } catch { /* storage unavailable */ }
    }
  }, [session]);

  const loadExhibitPreview = useCallback(async (fresh = false) => {
    try {
      const url = fresh ? '/api/exhibit?limit=4&offset=0&fresh=1' : '/api/exhibit?limit=4&offset=0';
      const res = await fetch(url, { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data?.entries)) {
        setExhibitPreview((data.entries as ExhibitEntry[]).slice(0, 4));
        setExhibitTotal(typeof data.total === 'number' ? data.total : data.entries.length);
      }
    } catch {
      /* preview is optional */
    }
  }, []);

  useEffect(() => {
    if (view === 'home') void loadExhibitPreview();
  }, [view, loadExhibitPreview]);

  const profile = useMemo(() => session ? buildProfile(session.answers) : null, [session?.answers]);
  const step = session?.step ?? 0;
  const isFinal = step === STEPS - 1;
  const chapter = ERAS[Math.min(step, 4)];
  const stepKey = isFinal ? 'final' : chapterKey(chapter.id);
  const made = session ? madeChoices(session.answers) : [];
  const sofar = session ? portraitDetails(session.answers) : [];
  const leadingEra = made.length ? rankEras(session!.answers)[0] : null;

  const start = () => {
    const s: PortraitSession = { id: uid(), manageToken: uid(), name: name.trim() || 'Traveller', answers: {}, step: 0, completed: false, createdAt: new Date().toISOString() };
    setSession(s); setPhoto(''); setNotice(''); setPortraitError(''); setExhibitError(''); syncedChapterSigRef.current = ''; setView('intro');
  };
  const resume = () => {
    if (!session) return;
    setNotice(''); setPortraitError(''); setExhibitError(''); setView(session.completed ? 'portrait' : 'quiz');
  };
  const reset = () => {
    try { localStorage.removeItem(STORAGE_KEY); } catch { /* storage unavailable */ }
    setSession(null); setName(''); setPhoto(''); setNotice(''); setPortraitError(''); setExhibitError(''); syncedChapterSigRef.current = ''; setView('home');
  };

  const choose = (optionId: string) => {
    setSession(cur => cur && { ...cur, answers: { ...cur.answers, [stepKey]: optionId } });
  };
  const goBack = () => {
    if (!session) return;
    if (session.step === 0) setView('intro'); else setSession(cur => cur && { ...cur, step: cur.step - 1 });
  };
  const goNext = () => {
    if (!session || !session.answers[stepKey]) return;
    if (!isFinal) void paintChapter(session, chapter.id);
    if (session.step < STEPS - 1) { setSession(cur => cur && { ...cur, step: cur.step + 1 }); return; }
    const finished: PortraitSession = { ...session, completed: true, portraitUrl: undefined, portraitSource: undefined, portraitFromPhoto: false };
    setSession(finished); setNotice(''); setPortraitError(''); setView('results'); void generatePortrait(finished, photo);
  };

  /** Paints a chapter's collection artwork in the background. Failures are silent; the card falls back to the era's mark. */
  const paintChapter = async (s: PortraitSession, eraId: number) => {
    const m = madeChoices(s.answers).find(x => x.eraId === eraId);
    if (!m || !aiMode || s.chapterArt?.[eraId]?.choiceId === m.choice.id) return;
    const data = await fetch('/api/artwork', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: chapterArtPrompt(m), kind: 'chapter' })
    }).then(r => r.ok ? r.json() : null).catch(() => null);
    if (typeof data?.dataUrl !== 'string') return;
    setSession(cur => cur && cur.id === s.id && cur.answers[chapterKey(eraId)] === m.choice.id
      ? { ...cur, chapterArt: { ...cur.chapterArt, [eraId]: { choiceId: m.choice.id, url: data.dataUrl } } } : cur);
  };

  /** Paints the visitor's future goal in their matched era's style, using FLUX.2 Klein AI face editing when a photo is provided. */
  const generatePortrait = async (s: PortraitSession, withPhoto = photo) => {
    const p = buildProfile(s.answers);
    if (!p) return;
    const fallback = makeFallbackPortrait(p.eraId, p.archetype.title.toUpperCase(), s.id);
    const update = (fn: (cur: PortraitSession) => PortraitSession) => setSession(cur => cur && cur.id === s.id ? fn(cur) : cur);

    if (!aiMode) {
      setPortraitError('');
      update(cur => ({ ...cur, portraitUrl: fallback, portraitSource: 'demo', portraitFromPhoto: false }));
      return;
    }

    setGenerating(true);
    setPortraitError('');
    const endpoint = withPhoto ? '/api/portrait-photo' : '/api/artwork';
    const body = withPhoto
      ? { prompt: p.photoImagePrompt, photo: withPhoto }
      : { prompt: p.imagePrompt, kind: 'portrait' };

    try {
      const res = await fetch(endpoint, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
      });
      const data = await res.json().catch(() => null);
      if (res.ok && typeof data?.dataUrl === 'string') {
        update(cur => ({ ...cur, portraitUrl: data.dataUrl, portraitSource: 'ai', portraitFromPhoto: Boolean(withPhoto) }));
        if (withPhoto) setNotice('Your AI face-edited portrait is ready.');
      } else {
        const message = typeof data?.error === 'string' && data.error
          ? data.error
          : `Image service returned status ${res.status}.`;
        setPortraitError(message);
        update(cur => withPhoto && cur.portraitUrl && cur.portraitSource === 'ai'
          ? cur
          : { ...cur, portraitUrl: fallback, portraitSource: 'unavailable', portraitFromPhoto: false });
      }
    } catch (error) {
      setPortraitError(error instanceof Error ? error.message : 'Could not reach the AI image service.');
      update(cur => withPhoto && cur.portraitUrl && cur.portraitSource === 'ai'
        ? cur
        : { ...cur, portraitUrl: fallback, portraitSource: 'unavailable', portraitFromPhoto: false });
    } finally {
      setGenerating(false);
    }
  };

  /** Builds and submits an approved artwork entry (main painted future + all 5 era chapter artworks) to the public Exhibit. */
  const submitToExhibit = useCallback(async (s: PortraitSession, p: CharacterProfile, silent = false) => {
    if (!s.portraitUrl) return;
    if (silent && exhibitSyncInFlightRef.current) return;
    exhibitSyncInFlightRef.current = true;
    const token = s.manageToken || uid();
    if (!silent) { setExhibitSaving(true); setExhibitError(''); }

    try {
      const preparedImage = await prepareExhibitImage(s.portraitUrl, 800, 0.8);
      const allMade = madeChoices(s.answers);
      const fallbackSource = aiMode ? 'unavailable' : 'demo';
      const chapterArt: ExhibitChapterArt[] = await Promise.all(
        allMade.map(async m => {
          const generated = s.chapterArt?.[m.eraId]?.choiceId === m.choice.id ? s.chapterArt[m.eraId].url : null;
          const imageUrl = generated
            ? await prepareExhibitImage(generated, 440, 0.76)
            : makeFallbackChapterArt(m.eraId, m.choice.title, `${s.id}-${m.eraId}-${m.choice.id}`);
          return {
            eraId: m.eraId,
            eraName: m.era.name,
            choiceTitle: m.choice.title,
            reflection: m.effect.reflection,
            imageUrl,
            imageSource: generated ? 'ai' : fallbackSource
          };
        })
      );

      const res = await fetch('/api/exhibit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId: s.id,
          manageToken: token,
          visitorName: s.name,
          eraId: p.eraId,
          eraName: p.archetype.era,
          eraPeriod: p.era.period,
          personaTitle: p.archetype.title,
          goalTitle: p.goal.title,
          goalPhrase: p.goal.phrase,
          coreQuality: p.coreQuality,
          explanation: p.explanation.join(' '),
          imageUrl: preparedImage,
          imageSource: s.portraitSource || 'unavailable',
          chapterArt,
          approved: true
        })
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.entry?.id) {
        throw new Error(data?.error || 'Could not display your artwork in the Exhibit right now.');
      }

      const aiReadySig = allMade
        .filter(m => s.chapterArt?.[m.eraId]?.choiceId === m.choice.id)
        .map(m => `${m.eraId}-${m.choice.id}`)
        .join(',');
      syncedChapterSigRef.current = `${s.id}:${aiReadySig}`;
      setSession(cur => cur && cur.id === s.id
        ? { ...cur, manageToken: token, exhibitApproved: true, exhibitEntryId: data.entry.id, exhibitPublishedUrl: s.portraitUrl }
        : cur);
      if (!silent) {
        setNotice(s.exhibitApproved ? 'Your Exhibit artworks have been updated.' : 'Your artworks are now on display in the Exhibit.');
        void loadExhibitPreview(true);
      }
    } catch (error) {
      if (!silent) {
        setExhibitError(error instanceof Error ? error.message : 'Could not publish your artworks right now.');
      }
    } finally {
      exhibitSyncInFlightRef.current = false;
      if (!silent) setExhibitSaving(false);
    }
  }, [aiMode, loadExhibitPreview]);

  /** Handles ticking or unticking the Exhibit approval checkbox. */
  const handleExhibitToggle = async (approved: boolean) => {
    if (!session || !profile) return;
    if (approved) {
      await submitToExhibit(session, profile, false);
      return;
    }

    setExhibitSaving(true);
    setExhibitError('');
    try {
      if (session.manageToken) {
        const res = await fetch('/api/exhibit', {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sessionId: session.id, manageToken: session.manageToken })
        });
        const data = await res.json().catch(() => null);
        if (!res.ok) throw new Error(data?.error || 'Could not remove your artwork from the Exhibit.');
      }
      syncedChapterSigRef.current = '';
      setSession(cur => cur && cur.id === session.id
        ? { ...cur, exhibitApproved: false, exhibitEntryId: undefined, exhibitPublishedUrl: undefined }
        : cur);
      setNotice('Your artwork has been removed from the Exhibit.');
      void loadExhibitPreview(true);
    } catch (error) {
      setExhibitError(error instanceof Error ? error.message : 'Could not update your Exhibit approval right now.');
    } finally {
      setExhibitSaving(false);
    }
  };

  // If background chapter artworks finish after the visitor already approved this exact portrait,
  // debounce and sync them in a single quiet update instead of firing one POST per chapter.
  useEffect(() => {
    if (!session || !profile || !session.exhibitApproved || !session.portraitUrl) return;
    if (session.exhibitPublishedUrl !== session.portraitUrl || exhibitSaving || generating) return;
    const readyMade = madeChoices(session.answers).filter(m => session.chapterArt?.[m.eraId]?.choiceId === m.choice.id);
    const sig = `${session.id}:${readyMade.map(m => `${m.eraId}-${m.choice.id}`).join(',')}`;
    if (readyMade.length > 0 && sig !== syncedChapterSigRef.current) {
      const timer = window.setTimeout(() => {
        if (exhibitSyncInFlightRef.current) return;
        syncedChapterSigRef.current = sig;
        void submitToExhibit(session, profile, true);
      }, 1500);
      return () => window.clearTimeout(timer);
    }
  }, [session, profile, exhibitSaving, generating, submitToExhibit]);

  /** Shares the story (with the portrait when the device supports file sharing), or copies it as a fallback. */
  const shareStory = async () => {
    if (!session || !profile) return;
    const url = window.location.origin;
    const text = `I’m ${profile.archetype.title}: my money story found its home in ${midSentence(profile.archetype.era)}. Discover yours with FAB’s Five Eras of Money.`;
    try {
      if (navigator.share) {
        const data: ShareData = { title: 'Five Eras of Money', text, url };
        if (session.portraitUrl) {
          const blob = await (await fetch(session.portraitUrl)).blob();
          const file = new File([blob], portraitFile(session, profile), { type: blob.type });
          if (navigator.canShare?.({ files: [file] })) data.files = [file];
        }
        await navigator.share(data);
        return;
      }
      await navigator.clipboard.writeText(`${text} ${url}`);
      setNotice('Your story was copied. Paste it anywhere to share it.');
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return; // the visitor closed the share sheet
      setNotice('Sharing isn’t available here. Download your picture to share it instead.');
    }
  };

  return <main className="app-shell">
    <header className="topbar">
      <a className="brand" href="#top" onClick={e => { e.preventDefault(); setView('home'); }}>
        <BrandLogo />
      </a>
      <div className="top-right">
        <nav className="top-nav" aria-label="Primary">
          <Link className="nav-link" href="/exhibit">EXHIBIT{exhibitTotal > 0 ? ` (${exhibitTotal})` : ''}</Link>
        </nav>
        <SponsorBadge variant="topbar" />
        <span className="prototype-tag" title="Concept prototype pending FAB review">{aiMode ? 'PROTOTYPE' : 'PROTOTYPE · DEMO'}</span>
      </div>
    </header>

    {view === 'home' && <section className="hero" id="top"><div className="hero-copy"><p className="eyebrow">FIVE ERAS. SIX CHOICES. ONE MONEY STORY.</p><h1 className="balance">What does your money say about <em>you</em>?</h1><p className="hero-lede">Travel through five eras of money in this region, from ancient copper trade to today&apos;s digital payments. Make the choices that feel like yours. At the end, discover your money persona, see your future goal brought to life, and find FAB products that may suit you.</p><div className="hero-actions"><div className="name-field"><label htmlFor="visitor">YOUR FIRST NAME</label><input id="visitor" value={name} onChange={e => setName(e.target.value)} placeholder="Enter your first name" maxLength={32} autoComplete="given-name" /></div><button className="primary-button" onClick={session ? resume : start}>{session ? (session.completed ? 'View your money story' : 'Continue your journey') : 'Discover your money story'} <span>↗</span></button></div><div className="hero-note">NO ACCOUNT NEEDED · NO FINANCIAL DETAILS ASKED · ABOUT 3–5 MINUTES{session && <> · <button className="inline-link" onClick={reset}>START OVER</button></>}</div></div><div className="hero-art"><div className="art-frame"><div className="frame-top">FIG. 01 — YOUR MONEY STORY</div><div className="collage"><div className="collage-disc" /><div className="collage-line" /><div className="collage-hand">◎</div><div className="collage-caption">Every choice<br />leaves a mark.</div></div><div className="frame-bottom"><span>FROM COPPER TO A TAP</span></div></div><div className="floating-note">A PERSONAL<br />MONEY HISTORY <span>◎</span></div></div><div className="hero-bottom"><span>SCROLL TO EXPLORE</span><span>↓</span><SponsorBadge variant="hero" label="OFFICIAL SPONSOR" /></div></section>}

    {view === 'home' && <section className="how-section"><div className="section-heading"><div><p className="eyebrow">HOW IT WORKS</p><h2>A money story<br />shaped by your choices.</h2></div></div><ol className="how-steps">{HOW_STEPS.map((step, i) => <li className="how-step" key={step.title}><span className="how-number">0{i + 1}</span><h3>{step.title}</h3><p>{step.description}</p></li>)}</ol></section>}

    {view === 'home' && <section className="eras-section"><div className="section-heading"><div><p className="eyebrow">THE FIVE ERAS OF MONEY</p><h2>Five eras.<br />Five ways with money.</h2></div><p>Your choices will reveal which money persona reflects you best. Each era brings a different way of earning, saving, sharing and planning.</p></div><div className="era-strip">{ERAS.map((e, i) => { const a = ARCHETYPES[e.id as EraId]; return <article className="era-tile" key={e.id}><div className={`era-thumb era-${e.id}`}>{e.image ? <img src={e.image} alt={e.imageAlt} style={{ objectPosition: e.imagePosition }} /> : <b>{ERA_GLYPHS[i]}</b>}<span>0{i + 1}</span></div><p className="era-period">0{i + 1} — {a.era} · {e.period}</p><h3>{a.title}</h3><p>{a.description}</p></article>; })}</div></section>}

    {view === 'home' && <section className="exhibit-preview-section">
      <div className="section-heading">
        <div>
          <p className="eyebrow">THE PUBLIC EXHIBIT</p>
          <h2>Futures painted<br /><em>by fellow visitors.</em></h2>
        </div>
        <div className="exhibit-preview-aside">
          <p>Visitors can approve displaying their painted future on our public Exhibit wall. Explore the gallery of money stories shared so far.</p>
          <Link className="secondary-button exhibit-preview-cta" href="/exhibit">Explore the Exhibit{exhibitTotal > 0 ? ` (${exhibitTotal})` : ''} <span>↗</span></Link>
        </div>
      </div>
      {exhibitPreview.length > 0 ? (
        <div className="exhibit-preview-grid">
          {exhibitPreview.map((entry, idx) => (
            <Link className="exhibit-preview-card" href="/exhibit" key={entry.id}>
              <div className="exhibit-frame">
                <div className="frame-top">
                  <span>NO. {String(exhibitTotal - idx).padStart(2, '0')} — {entry.visitorName.toUpperCase()}</span>
                  <span>{entry.eraName.toUpperCase()}</span>
                </div>
                <div className="exhibit-canvas">
                  <img src={entry.imageUrl} alt={`${entry.goalTitle}, painted for ${entry.visitorName}`} loading="lazy" decoding="async" />
                </div>
                <div className="frame-bottom">
                  <span>{entry.goalTitle.toUpperCase()}</span>
                  <span>{entry.personaTitle.toUpperCase()}</span>
                </div>
                {entry.chapterArt.length > 0 && (
                  <div className="exhibit-preview-chapters" aria-label={`${entry.chapterArt.length} chapter artworks`}>
                    {entry.chapterArt.map(ch => (
                      <img key={ch.eraId} src={ch.imageUrl} alt={`${ch.eraName}: ${ch.choiceTitle}`} loading="lazy" decoding="async" />
                    ))}
                  </div>
                )}
              </div>
            </Link>
          ))}
        </div>
      ) : (
        <div className="exhibit-preview-banner">
          <span className="exhibit-preview-mark" aria-hidden="true">◎</span>
          <div>
            <h3>Be among the first on the Exhibit wall.</h3>
            <p>Complete your five-era journey and tick the approval box beneath your artwork to display it alongside fellow visitors.</p>
          </div>
          <Link className="primary-button" href="/exhibit">Visit the Exhibit <span>↗</span></Link>
        </div>
      )}
    </section>}

    {view === 'intro' && session && <section className="stage-view"><div className="stage-copy"><p className="eyebrow">YOUR STORY BEGINS HERE</p><h1>Every choice<br /><em>leaves a mark.</em></h1><p className="stage-lede">Six choices. No right or wrong answers, and no financial details needed. Just the decisions that feel most like you.</p><p className="stage-closing">Let&apos;s discover your money story.</p><button className="primary-button" onClick={() => setView('quiz')}>Begin <span>↗</span></button></div></section>}

    {view === 'quiz' && session && <section className="chapter-view">
      <div className="chapter-top"><button className="back-link" onClick={() => setView('home')}>← OVERVIEW</button><span>{isFinal ? 'FINAL REFLECTION' : `CHAPTER ${String(step + 1).padStart(2, '0')} / 0${CHAPTERS}`}</span><span>{session.name.toUpperCase()}</span></div>
      <div className="progress-track quiz-progress">{Array.from({ length: STEPS }, (_, i) => <div key={i} className={i < step || (i === step && session.answers[stepKey]) ? 'filled' : ''} />)}</div>
      <div className="chapter-grid">
        {!isFinal ? <div className="chapter-copy">
          <p className="eyebrow">CHAPTER {String(chapter.id).padStart(2, '0')} — {chapter.name.toUpperCase()}</p>
          <p className="period-label">{chapter.period.toUpperCase()} · {chapter.eyebrow}</p>
          <h1>{chapter.title}<br /><em>{chapter.titleEm}</em></h1>
          <p className="chapter-intro">{chapter.intro}</p>
          <div className="scene-box"><span>THE MOMENT</span><p>{chapter.scene}</p></div>
          <div className="choice-heading"><span>THE QUESTION</span><span>SHAPES YOUR PICTURE&apos;S {CHAPTER_DIMENSIONS[chapter.id as EraId].toUpperCase()}</span></div>
          <p className="chapter-question">{chapter.question}</p>
          <div className="choices" role="radiogroup" aria-label={chapter.question}>
            {[...chapter.choices].sort((a, b) => optionRank(session.id + chapter.id, a.id) - optionRank(session.id + chapter.id, b.id)).map((c, i) => {
              const chosen = session.answers[stepKey] === c.id;
              return <button key={c.id} role="radio" aria-checked={chosen} className={`choice ${chosen ? 'chosen' : ''}`} onClick={() => choose(c.id)}><span className="choice-id">{String.fromCharCode(65 + i)}</span><span className="choice-text"><b>{c.title}</b><small>{c.description}</small></span><span className="choice-arrow">{chosen ? '●' : '↗'}</span></button>;
            })}
          </div>
          <div className="quiz-nav"><button className="secondary-button" onClick={goBack}>← Back</button><button className="primary-button" disabled={!session.answers[stepKey]} onClick={goNext}>Make this choice <span>↗</span></button></div>
          <p className="chapter-footnote">{chapter.choices.find(c => c.id === session.answers[stepKey])?.consequence || 'There are no right or wrong answers. Your decision becomes part of the money story you carry forward.'}</p>
        </div> : <div className="chapter-copy">
          <p className="eyebrow">{FINAL_QUESTION.eyebrow}</p>
          <p className="period-label">TODAY</p>
          <h1>{FINAL_QUESTION.title}<br /><em>{FINAL_QUESTION.titleEm}</em></h1>
          <p className="chapter-intro">{FINAL_QUESTION.intro}</p>
          <p className="chapter-intro final-closing">{FINAL_QUESTION.introClosing}</p>
          <div className="choice-heading"><span>THE QUESTION</span><span>BECOMES THE SUBJECT OF YOUR PICTURE</span></div>
          <p className="chapter-question">{FINAL_QUESTION.prompt}</p>
          <div className="choices" role="radiogroup" aria-label={FINAL_QUESTION.prompt}>
            {[...GOALS].sort((a, b) => optionRank(session.id + 'final', a.id) - optionRank(session.id + 'final', b.id)).map((f, i) => {
              const chosen = session.answers.final === f.id;
              return <button key={f.id} role="radio" aria-checked={chosen} className={`choice ${chosen ? 'chosen' : ''}`} onClick={() => choose(f.id)}><span className="choice-id">{String.fromCharCode(65 + i)}</span><span className="choice-text"><b>{f.title}</b><small>{f.description}</small></span><span className="choice-arrow">{chosen ? '●' : '↗'}</span></button>;
            })}
          </div>
          <VisitorPhotoPicker
            photo={photo}
            visitorName={session.name}
            variant="journey"
            onChange={dataUrl => {
              setPhoto(dataUrl);
              setNotice('Your photo is ready — we’ll paint your face into your final picture.');
            }}
            onRemove={() => setPhoto('')}
          />
          <div className="quiz-nav"><button className="secondary-button" onClick={goBack}>← Back</button><button className="primary-button" disabled={!session.answers.final} onClick={goNext}>{photo ? 'Paint me into my future' : 'Finish my journey'} <span>↗</span></button></div>
          <p className="chapter-footnote">{photo ? 'Your face and your goal will be painted together in the style of the era that matches you.' : 'Your goal becomes the subject of your picture, painted in the style of the era that matches you.'}</p>
        </div>}
        <div className="chapter-visual">
          {!isFinal ? <EraPanel eraId={chapter.id} label={chapter.name.toUpperCase()} />
            : <div className={`visual-art ${leadingEra ? `visual-${leadingEra}` : ''}`}>
                <div className="visual-orbit orbit-one" />
                <div className="visual-orbit orbit-two" />
                {photo ? (
                  <div className="visual-visitor-medallion">
                    <img src={photo} alt={`${session.name}`} />
                  </div>
                ) : (
                  <div className="visual-core">✳</div>
                )}
                <div className="visual-label">{photo ? `TODAY · ${session.name.toUpperCase()} IN THE PICTURE` : 'TODAY · YOUR FUTURE AWAITS'}</div>
              </div>}
          <div className="visual-caption"><span>YOUR PICTURE SO FAR</span>
            {sofar.length === 0 ? <p>Each decision adds a detail to the picture of your future: its symbol, setting, expression, colour and composition. Your final choice decides what it shows.</p>
              : <ul className="sofar-list">{sofar.map(d => <li key={d.label}><span>{d.label}</span>{d.detail}</li>)}</ul>}
          </div>
          {!isFinal && <div className="history-note"><span>HISTORICAL NOTE</span><p>{chapter.fact}</p><a href={sourceLink(chapter.source)} target="_blank" rel="noreferrer">Explore a reference ↗</a></div>}
        </div>
      </div>
    </section>}

    {view === 'results' && session && <section className="stage-view"><div className="stage-copy"><p className="eyebrow">SIX CHOICES. ONE MONEY STORY.</p><h1>Every choice<br /><em>left a mark.</em></h1><p className="stage-lede">Across five eras of money, your decisions revealed how you save, spend, share and plan.</p><p className="stage-closing">{photo ? 'Now, see yourself inside the future those choices point to.' : 'Now, see the future those choices point to.'}</p><button className="primary-button" onClick={() => setView('portrait')}>Reveal my money story <span>↗</span></button><p className="stage-status" role="status">{generating || !session.portraitUrl ? (photo ? 'YOUR STORY IS COMPLETE · PAINTING YOUR FACE INTO YOUR FUTURE' : 'YOUR STORY IS COMPLETE · YOUR PICTURE IS BEING PAINTED')
      : session.portraitSource === 'ai' ? 'YOUR MONEY STORY IS READY'
      : session.portraitSource === 'demo' ? 'YOUR STORY IS COMPLETE · DEMO MODE, SO YOU’LL SEE A PREVIEW PICTURE'
      : 'YOUR STORY IS COMPLETE · THE IMAGE SERVICE IS UNAVAILABLE RIGHT NOW, SO YOU’LL SEE A PREVIEW PICTURE'}</p></div></section>}

    {view === 'portrait' && session && profile && <PortraitView
      session={session} profile={profile} generating={generating} portraitError={portraitError}
      photo={photo}
      onPhotoChange={dataUrl => {
        setPhoto(dataUrl);
        void generatePortrait(session, dataUrl);
      }}
      onPhotoRemove={() => {
        setPhoto('');
        void generatePortrait(session, '');
      }}
      exhibitSaving={exhibitSaving} exhibitError={exhibitError}
      onExhibitToggle={approved => void handleExhibitToggle(approved)}
      onExhibitUpdate={() => void submitToExhibit(session, profile, false)}
      onRegenerate={() => void generatePortrait(session, photo)} onReset={reset} onShare={() => void shareStory()}
    />}

    {notice && <div className="toast" role="status"><span>✳</span>{notice}<button onClick={() => setNotice('')} aria-label="Dismiss">×</button></div>}
    <footer className="footer">
      <a className="brand" href="#top" onClick={e => { e.preventDefault(); setView('home'); }}><BrandLogo size="compact" /></a>
      <SponsorBadge variant="footer" label="OFFICIAL SPONSOR" />
      <div className="footer-links">
        <Link className="footer-link" href="/exhibit">THE EXHIBIT</Link>
        <a className="footer-link" href={FAB_HOME} target="_blank" rel="noreferrer">BANKFAB.COM ↗</a>
      </div>
    </footer>
  </main>;
}

/** The large era panel beside each chapter: the era's reference image, or its gradient and mark until one is set. */
function EraPanel({ eraId, label }: { eraId: number; label: string }) {
  const era = ERAS[eraId - 1];
  return <div className={`visual-art visual-${eraId} ${era.image ? 'has-image' : ''}`}>
    {era.image ? <img src={era.image} alt={era.imageAlt} style={{ objectPosition: era.imagePosition }} />
      : <><div className="visual-orbit orbit-one" /><div className="visual-orbit orbit-two" /><div className="visual-core">{ERA_GLYPHS[eraId - 1]}</div></>}
    <div className="visual-label">{label}</div>
  </div>;
}

function portraitFile(session: PortraitSession, profile: CharacterProfile) {
  const ext = session.portraitUrl?.startsWith('data:image/svg') ? 'svg' : 'jpg';
  return `five-eras-of-money-${profile.archetype.title.toLowerCase().replace(/[^a-z]+/g, '-').replace(/^-|-$/g, '')}.${ext}`;
}

function PortraitView(props: {
  session: PortraitSession; profile: CharacterProfile; generating: boolean; portraitError: string;
  photo: string;
  onPhotoChange: (dataUrl: string) => void;
  onPhotoRemove: () => void;
  exhibitSaving: boolean; exhibitError: string;
  onExhibitToggle: (approved: boolean) => void;
  onExhibitUpdate: () => void;
  onRegenerate: () => void; onReset: () => void; onShare: () => void;
}) {
  const { session, profile, generating, portraitError, photo, exhibitSaving, exhibitError } = props;
  const { era, archetype, goal } = profile;
  const made = madeChoices(session.answers);
  const products = PRODUCT_MATCHES[profile.eraId];
  const portraitFileName = portraitFile(session, profile);
  const isExhibited = Boolean(session.exhibitApproved);
  const hasNewerArtwork = Boolean(
    isExhibited && session.portraitUrl && session.exhibitPublishedUrl && session.exhibitPublishedUrl !== session.portraitUrl
  );
  const checkboxDisabled = generating || exhibitSaving || !session.portraitUrl;

  return <section className="portrait-view">
    {/* Part A — money persona */}
    <div className="gallery-header"><p className="eyebrow">YOUR MONEY PERSONA</p><h1>{session.name},<br /><em>this is your <span className="nowrap">money story.</span></em></h1><p>Five eras. Six decisions. One money profile shaped by the choices you made.</p></div>
    <div className="identity-card">
      <h2>{archetype.title}</h2>
      <p>{archetype.interpretation}</p>
      <div className="profile-bars"><span>YOUR MONEY PROFILE</span>
        <ul>{QUALITIES.map(q => <li key={q}><b>{QUALITY_LABELS[q]}</b><i><em style={{ width: `${profile.scores[q]}%` }} /></i><small>{profile.scores[q]}/100</small></li>)}</ul>
      </div>
      <dl><div><dt>Matched era</dt><dd>{archetype.era}</dd></div><div><dt>Strongest quality</dt><dd>{profile.coreQuality}</dd></div></dl>
      <p className="identity-note">A creative persona to start a conversation about money. It is not a financial assessment.</p>
    </div>

    {/* Part B — the future goal, painted */}
    <section className="portrait-section">
      <div className="portrait-intro"><p className="eyebrow">YOUR FUTURE, PAINTED</p><h2>{goal.title},<br /><em>in the style of your era.</em></h2><p>{session.portraitFromPhoto ? `${session.name} inside your hope for ${goal.phrase}, AI-painted in the artistic language of ${midSentence(archetype.era)}.` : `Your hope for ${goal.phrase}, painted in the artistic language of ${midSentence(archetype.era)}.`}</p></div>
      <figure className="portrait-frame">
        <div className="frame-top"><span>FIG. 01 — {session.name.toUpperCase()}</span><span>{archetype.era.toUpperCase()}</span></div>
        <div className="portrait-canvas">
          {session.portraitUrl ? <img src={session.portraitUrl} alt={`${goal.title}, painted in the style of ${archetype.era}`} />
            : <div className={`visual-art visual-${profile.eraId}`}><div className="visual-orbit orbit-one" /><div className="visual-core">{ERA_GLYPHS[profile.eraId - 1]}</div><div className="visual-label">{generating ? (photo ? 'AI IS PAINTING YOUR FACE INTO YOUR FUTURE…' : 'PAINTING YOUR FUTURE…') : 'PICTURE PENDING'}</div></div>}
          {generating && session.portraitUrl && (
            <div className="portrait-generating-overlay" role="status">
              <span className="portrait-spinner" aria-hidden="true">✳</span>
              <b>{photo ? 'AI is painting your face into your future…' : 'Painting your future…'}</b>
              <small>{photo ? 'FLUX.2 Klein · AI portrait painting (usually a few seconds)' : 'FLUX · Painting your era artwork'}</small>
            </div>
          )}
        </div>
        <figcaption className="frame-bottom">
          <span>{session.portraitFromPhoto ? 'YOU → YOUR FUTURE' : 'YOUR CHOICES → YOUR FUTURE'}</span>
          <span>
            {session.portraitSource === 'ai'
              ? (session.portraitFromPhoto ? `AI PORTRAIT · ${era.period.toUpperCase()}` : era.period.toUpperCase())
              : session.portraitUrl ? 'PREVIEW' : ''}
          </span>
        </figcaption>
      </figure>
      {!generating && (session.portraitSource === 'unavailable' || portraitError) && (
        <div className="service-note" role="status">
          <b>{photo ? 'We couldn’t finish the AI face-edited portrait right now.' : 'Your journey is complete, and your results are saved.'}</b>{' '}
          {portraitError || 'The AI image service isn’t available right now, so a preview in your era’s style is shown.'}{' '}
          <button className="inline-link" onClick={props.onRegenerate}>Try AI painting again</button>
        </div>
      )}
      {!generating && session.portraitSource === 'demo' && <div className="service-note" role="status"><b>Your journey is complete.</b> Demo mode skips AI painting, so an era preview is shown. Open without ?demo to run FLUX.2 Klein AI face editing.</div>}
      <div className="portrait-explanation"><span>HOW YOUR CHOICES SHAPED IT</span><p>{profile.explanation.join(' ')}</p></div>
      <div className="portrait-actions">
        <button className="secondary-button" onClick={props.onRegenerate} disabled={generating}>{generating ? (photo ? 'AI painting your face…' : 'Painting…') : session.portraitSource === 'ai' ? 'Paint another version' : 'Paint my picture with AI'}</button>
      </div>

      {/* Add, retake or remove visitor face photo for the final artwork */}
      <VisitorPhotoPicker
        photo={photo}
        visitorName={session.name}
        variant="portrait"
        disabled={generating}
        onChange={props.onPhotoChange}
        onRemove={props.onPhotoRemove}
      />

      {/* User approval tickbox for the public Exhibit */}
      <div className={`exhibit-consent ${isExhibited ? 'is-approved' : ''}`} id="exhibit-approval">
        <div className="exhibit-consent-head">
          <span className="exhibit-consent-eyebrow">PUBLIC EXHIBIT · VISITOR APPROVAL</span>
          <span className={`exhibit-consent-status ${isExhibited ? 'is-live' : ''}`} role="status">
            {exhibitSaving ? 'SAVING…' : isExhibited ? '✓ ON DISPLAY' : 'PRIVATE BY DEFAULT'}
          </span>
        </div>

        <label
          className={`exhibit-checkbox ${checkboxDisabled ? 'is-disabled' : ''}`}
          htmlFor="exhibit-approval-checkbox"
        >
          <input
            id="exhibit-approval-checkbox"
            type="checkbox"
            checked={isExhibited}
            disabled={checkboxDisabled}
            onChange={e => props.onExhibitToggle(e.target.checked)}
          />
          <span className="exhibit-tickbox" aria-hidden="true">
            <svg viewBox="0 0 16 16" fill="none">
              <path d="M3.2 8.4L6.4 11.5L12.8 4.8" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
          <span className="exhibit-checkbox-copy">
            <b>Approve &amp; display my generated artworks on the Exhibit page</b>
            <small>
              Tick this box to showcase your {session.portraitFromPhoto ? 'painted portrait (featuring your likeness)' : 'painted future'} and all five era artworks alongside your first name ({session.name}), money persona and matched era on the public Exhibit page. Untick at any time to remove them.
            </small>
          </span>
        </label>

        {hasNewerArtwork && (
          <div className="exhibit-update-bar" role="status">
            <span>You painted a new version since publishing.</span>
            <button
              type="button"
              id="exhibit-update-version-btn"
              className="inline-link"
              onClick={props.onExhibitUpdate}
              disabled={exhibitSaving || generating}
            >
              Update Exhibit with this version ↗
            </button>
          </div>
        )}

        {exhibitError && <p className="exhibit-consent-error" role="alert">{exhibitError}</p>}

        <div className="exhibit-consent-foot">
          <span>
            {generating || !session.portraitUrl
              ? 'Approval will unlock once your artwork finishes painting.'
              : isExhibited
                ? 'Your main artwork and five era artworks are live in the public Exhibit.'
                : 'Nothing is shared publicly unless you tick the box above.'}
          </span>
          <Link className="exhibit-consent-link" href="/exhibit">
            {isExhibited ? 'View in the Exhibit ↗' : 'Browse the Exhibit ↗'}
          </Link>
        </div>
      </div>
    </section>

    {/* Part C — FAB products that may suit this persona */}
    <section className="products-section">
      <div className="section-heading">
        <div>
          <p className="eyebrow">PRODUCTS THAT MAY SUIT YOU</p>
          <h2>For {archetype.title},<br />from FAB.</h2>
        </div>
        <div className="products-heading-aside">
          <SponsorBadge variant="section" />
          <p>Based on your money profile, these FAB products may be worth exploring. They are suggestions to help you decide, not personal financial advice.</p>
        </div>
      </div>
      <div className="product-grid">{products.map(p => <article className="product-card" key={p.name}>
        <p className="product-category">{p.category.toUpperCase()}</p>
        <h3>{p.name}</h3>
        <p className="product-summary">{p.summary}</p>
        <p className="product-why"><span>Why it may suit you</span>{p.why}</p>
        {p.minSalary && <p className="product-eligibility">Minimum monthly salary: AED {p.minSalary.toLocaleString('en-AE')}</p>}
        <p className="product-terms">Terms and conditions apply.</p>
        <a href={p.url} target="_blank" rel="noreferrer">Learn more on bankfab.com ↗</a>
      </article>)}</div>
      <p className="products-disclaimer">{FAB_DISCLAIMER} Eligibility, fees and terms are set by FAB and may change. <a href={FAB_HOME} target="_blank" rel="noreferrer">Explore FAB personal banking ↗</a></p>
    </section>

    {/* Part D — the journey through money */}
    <section className="collection-section">
      <div className="section-heading"><div><p className="eyebrow">YOUR JOURNEY THROUGH MONEY</p><h2>Five moments<br />that made you.</h2></div><p>Every decision left a mark. Together, they tell the story behind your money persona.</p></div>
      <div className="era-strip">{made.map(m => <article className="era-tile collection-card" key={m.eraId}>
        <div className={`era-thumb era-${m.eraId}`}>{session.chapterArt?.[m.eraId]?.choiceId === m.choice.id
          ? <img src={session.chapterArt[m.eraId].url} alt={`${m.era.name}: ${m.choice.title}`} />
          : <svg className="collection-mark" viewBox="0 0 44 44" aria-hidden="true"><path d={COLLECTION_MARKS[m.eraId - 1]} /></svg>}</div>
        <p className="era-period">0{m.eraId} · {m.era.name}</p>
        <h3>{m.choice.title}</h3>
        <p>{m.effect.reflection}</p>
      </article>)}</div>
    </section>

    {/* Closing */}
    <section className="gallery-end closing-section">
      <p className="eyebrow">THE STORY CONTINUES</p>
      <h2>Money changes.<br /><em>What you value remains.</em></h2>
      <p>Across five eras, money has taken many forms: copper, pearls, silver coins, dirham notes and now a tap on a screen. But every financial decision begins with something human: a need, a hope, a plan, a choice.</p>
      <p className="closing-line">This is yours.</p>
      <div className="gallery-actions">
        {session.portraitUrl && <a className="primary-button" href={session.portraitUrl} download={portraitFileName}>Download my picture <span>↗</span></a>}
        <Link className="secondary-button exhibit-action-link" href="/exhibit">Explore the Exhibit ↗</Link>
        <button className="secondary-button" onClick={props.onShare}>Share my money story</button>
        <button className="secondary-button" onClick={props.onReset}>Begin a new journey</button>
      </div>
    </section>
  </section>;
}
