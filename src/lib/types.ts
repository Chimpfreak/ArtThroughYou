import type { Answers, EraId } from './quiz';

/** One visitor's journey: five chapters and a final reflection, saved in the browser. */
export type PortraitSession = {
  id: string;
  name: string;
  answers: Answers;
  /** Index of the step currently shown (0–5). */
  step: number;
  completed: boolean;
  portraitUrl?: string;
  /** 'ai' = generated; 'demo' = AI mode was off; 'unavailable' = the image service failed, so a preview is shown. */
  portraitSource?: 'ai' | 'demo' | 'unavailable';
  /** True when the portrait was guided by an uploaded photo. The photo itself is never saved. */
  portraitFromPhoto?: boolean;
  /** Collection artworks keyed by chapter number; regenerated if the chapter's answer changes. */
  chapterArt?: Record<string, { choiceId: string; url: string }>;
  /** Random client-only token used to authorise updating or removing this session's Exhibit entry. */
  manageToken?: string;
  /** True when the visitor has ticked the approval checkbox to display their artwork in the Exhibit. */
  exhibitApproved?: boolean;
  /** Public Exhibit entry id once approved and stored. */
  exhibitEntryId?: string;
  /** The portrait URL currently published to the Exhibit, used to detect regenerated versions. */
  exhibitPublishedUrl?: string;
  createdAt: string;
};

/** One chapter artwork bundled with a visitor's approved Exhibit submission. */
export type ExhibitChapterArt = {
  eraId: EraId;
  eraName: string;
  choiceTitle: string;
  reflection: string;
  imageUrl: string;
  imageSource?: 'ai' | 'demo' | 'unavailable';
};

/** Publicly visible artwork approved by a visitor for display on the Exhibit page. */
export type ExhibitEntry = {
  id: string;
  visitorName: string;
  eraId: EraId;
  eraName: string;
  eraPeriod: string;
  personaTitle: string;
  goalTitle: string;
  goalPhrase: string;
  coreQuality: string;
  explanation: string;
  imageUrl: string;
  imageSource: 'ai' | 'demo' | 'unavailable';
  chapterArt: ExhibitChapterArt[];
  approved: true;
  approvedAt: string;
};

/** Payload sent when a visitor approves displaying their artwork in the Exhibit. */
export type ExhibitSubmission = {
  sessionId: string;
  manageToken: string;
  visitorName: string;
  eraId: EraId;
  eraName: string;
  eraPeriod: string;
  personaTitle: string;
  goalTitle: string;
  goalPhrase: string;
  coreQuality: string;
  explanation: string;
  imageUrl: string;
  imageSource: 'ai' | 'demo' | 'unavailable';
  chapterArt?: ExhibitChapterArt[];
  approved: true;
};

/** Counts of approved Exhibit showcases per matched era (1–5). */
export type ExhibitEraCounts = Record<EraId, number>;

/** Paginated response returned by the Exhibit store and GET /api/exhibit. */
export type ExhibitPageResult = {
  entries: ExhibitEntry[];
  /** Total approved showcases across all eras. */
  total: number;
  /** Total approved showcases matching the active era filter. */
  filteredTotal: number;
  /** Per-era showcase counts across the entire Exhibit archive. */
  eraCounts: ExhibitEraCounts;
  /** True when more showcases exist beyond offset + entries.length. */
  hasMore: boolean;
  offset: number;
  limit: number;
};
