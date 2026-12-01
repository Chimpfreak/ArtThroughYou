import { ERAS, type Choice, type Era } from './eras';

// Era ids: 1 Age of Trade, 2 Pearling Era, 3 Crossroads of Currencies, 4 The Dirham, 5 Digital Money.
export type EraId = 1 | 2 | 3 | 4 | 5;
const ERA_IDS: EraId[] = [1, 2, 3, 4, 5];

/**
 * Money personas, one per era. These are creative framings to start a conversation about money,
 * not financial assessments or classifications.
 */
export const ARCHETYPES: Record<EraId, { era: string; title: string; description: string; interpretation: string }> = {
  1: { era: 'The Age of Trade', title: 'The Trader', description: 'Resourceful, value-driven and always ready for the next opportunity.', interpretation: 'Your choices reflect resourcefulness, ambition and an eye for value. You like your money to work as hard as you do, and you are always ready to spot the next opportunity.' },
  2: { era: 'The Pearling Era', title: 'The Steady Saver', description: 'Patient, prepared and calm through uncertain seasons.', interpretation: 'Your choices reflect patience, discipline and a preference for being prepared. You would rather save before you spend, and you take comfort in knowing you are ready for whatever the season brings.' },
  3: { era: 'A Crossroads of Currencies', title: 'The Explorer', description: 'Curious, open-hearted and drawn to new experiences.', interpretation: 'Your choices reflect curiosity, openness and a love of experiences. You see money as a way to discover new places and to share moments with the people who matter.' },
  4: { era: 'The Dirham', title: 'The Guardian', description: 'Devoted, dependable and focused on family and community.', interpretation: 'Your choices reflect devotion, responsibility and care for others. You build for the long term, and the people you love are at the heart of your financial decisions.' },
  5: { era: 'Digital Money', title: 'The Future Maker', description: 'Forward-thinking, organised and ready for what comes next.', interpretation: 'Your choices reflect foresight, ambition and comfort with new ways of doing things. You plan for the long term and use today’s tools to make your money work smarter.' }
};

/** Which part of the future image each chapter's decision shapes. */
export const CHAPTER_DIMENSIONS: Record<EraId, string> = {
  1: 'Symbol', 2: 'Setting', 3: 'Expression', 4: 'Colour & light', 5: 'Composition'
};

/**
 * The money profile. Every answer adds points (0–3) to these five qualities. The persona is then
 * matched on the overall pattern of the profile, never on which chapter an answer came from.
 */
export const QUALITIES = ['security', 'growth', 'lifestyle', 'planning', 'family'] as const;
export type Quality = (typeof QUALITIES)[number];
type Points = Partial<Record<Quality, number>>;
export const QUALITY_LABELS: Record<Quality, string> = {
  security: 'Security', growth: 'Growth', lifestyle: 'Lifestyle', planning: 'Planning', family: 'Family & community'
};

/** Each persona's characteristic pattern across the five qualities (0–100). Only the shape matters. */
const ERA_PATTERNS: Record<EraId, Record<Quality, number>> = {
  1: { security: 25, growth: 85, lifestyle: 70, planning: 35, family: 40 }, // Trader: growth and value, enjoys the rewards
  2: { security: 85, growth: 30, lifestyle: 20, planning: 80, family: 50 }, // Steady Saver: security and planning
  3: { security: 25, growth: 50, lifestyle: 90, planning: 30, family: 55 }, // Explorer: experiences and connection
  4: { security: 75, growth: 30, lifestyle: 30, planning: 55, family: 90 }, // Guardian: family and security
  5: { security: 35, growth: 80, lifestyle: 50, planning: 75, family: 25 }  // Future Maker: growth and planning
};

type ChoiceEffect = {
  /** Points this decision adds to each quality of the money profile. */
  profile: Points;
  /** The quality this decision shows, used in "Your ___ inspired…". */
  quality: string;
  /** How that quality appears in the future image, for its chapter's dimension. */
  shape: string;
  /** One-line reflection on the journey card. */
  reflection: string;
};

// Keyed by chapter (era id), then by the choice id in eras.ts.
const EFFECTS: Record<EraId, Record<string, ChoiceEffect>> = {
  1: {
    A: { profile: { growth: 3 }, quality: 'appetite for growth', shape: 'a trader’s scale tipped with copper', reflection: 'You put your resources to work.' },
    B: { profile: { security: 2, planning: 1 }, quality: 'sense of security', shape: 'a sealed clay jar of copper ingots', reflection: 'You always keep something in reserve.' },
    C: { profile: { family: 3 }, quality: 'care for your family', shape: 'a basket of grain carried home', reflection: 'You put the people you love first.' },
    D: { profile: { growth: 1, planning: 2 }, quality: 'long-term thinking', shape: 'the prow of a sturdy trading boat', reflection: 'You invest today for a better tomorrow.' },
    E: { profile: { lifestyle: 3 }, quality: 'love of life’s pleasures', shape: 'a string of glowing carnelian beads', reflection: 'You believe money should bring joy too.' },
    F: { profile: { family: 2, planning: 1 }, quality: 'generosity', shape: 'two hands sharing a piece of copper', reflection: 'You believe prosperity is shared.' }
  },
  2: {
    A: { profile: { planning: 3 }, quality: 'careful planning', shape: 'a tidy harbour at dawn', reflection: 'You make a plan and stick to it.' },
    B: { profile: { security: 3 }, quality: 'independence from debt', shape: 'a quiet courtyard at home', reflection: 'You save before you spend.' },
    C: { profile: { family: 2, security: 1 }, quality: 'devotion to family', shape: 'a family home by the shore', reflection: 'You keep the people you love safe.' },
    D: { profile: { growth: 3 }, quality: 'willingness to take risks', shape: 'the open sea beyond the reef', reflection: 'You aim high and accept the risk.' },
    E: { profile: { lifestyle: 2, family: 1 }, quality: 'joy in the moment', shape: 'a lantern-lit homecoming feast', reflection: 'You make time to celebrate.' },
    F: { profile: { growth: 2, planning: 1 }, quality: 'drive to learn', shape: 'a pearl merchant’s workshop', reflection: 'You invest in what you know.' }
  },
  3: {
    A: { profile: { lifestyle: 2, growth: 1 }, quality: 'curiosity about the world', shape: 'a far-off, adventurous gaze', reflection: 'You collect experiences, not just things.' },
    B: { profile: { security: 3 }, quality: 'prudence', shape: 'a calm, steady expression', reflection: 'You protect what you have built.' },
    C: { profile: { family: 3 }, quality: 'loyalty to family', shape: 'a warm, caring expression', reflection: 'You carry your family with you.' },
    D: { profile: { planning: 3 }, quality: 'attention to detail', shape: 'a focused, thoughtful look', reflection: 'You know where every dirham goes.' },
    E: { profile: { growth: 3 }, quality: 'entrepreneurial spirit', shape: 'a confident, determined expression', reflection: 'You see opportunity everywhere.' },
    F: { profile: { lifestyle: 1, family: 2 }, quality: 'generous heart', shape: 'a soft, delighted smile', reflection: 'You show love through what you share.' }
  },
  4: {
    A: { profile: { security: 2, planning: 1 }, quality: 'trust in solid foundations', shape: 'clear morning light on white stone', reflection: 'You build on solid foundations.' },
    B: { profile: { family: 2, planning: 1 }, quality: 'commitment to family', shape: 'warm golden evening light', reflection: 'You build for the people you love.' },
    C: { profile: { growth: 3 }, quality: 'ambition', shape: 'bright, energetic midday light', reflection: 'You build something of your own.' },
    D: { profile: { lifestyle: 2, family: 1 }, quality: 'love of connection', shape: 'soft blue twilight', reflection: 'You value time with the people who matter.' },
    E: { profile: { family: 3 }, quality: 'community spirit', shape: 'warm lamplight shared across a courtyard', reflection: 'You believe in building together.' },
    F: { profile: { planning: 2, growth: 1 }, quality: 'appetite for knowledge', shape: 'crisp, even daylight', reflection: 'You understand before you act.' }
  },
  5: {
    A: { profile: { planning: 2, security: 1 }, quality: 'consistency', shape: 'a balanced, orderly composition', reflection: 'You make good habits automatic.' },
    B: { profile: { lifestyle: 2, growth: 1 }, quality: 'eye for value', shape: 'a lively composition full of detail', reflection: 'You make money work as you spend it.' },
    C: { profile: { growth: 2, planning: 1 }, quality: 'patience to grow', shape: 'a wide, open composition with room ahead', reflection: 'You think in years, not days.' },
    D: { profile: { security: 3 }, quality: 'foresight', shape: 'a sheltered, secure composition', reflection: 'You prepare for what life brings.' },
    E: { profile: { lifestyle: 3 }, quality: 'love of experiences', shape: 'a vibrant, joyful composition', reflection: 'You believe life is for living.' },
    F: { profile: { family: 3 }, quality: 'devotion', shape: 'figures gathered close together', reflection: 'You stay close, wherever you are.' }
  }
};

/** The final reflection: set in the present, not another era. It adds to the profile and sets the image's subject. */
export const FINAL_QUESTION = {
  eyebrow: 'FINAL REFLECTION · YOU, TODAY',
  title: 'And now,',
  titleEm: 'the future is yours.',
  intro: 'You have travelled through five eras of money. Every decision has revealed something about how you save, spend, share and plan.',
  introClosing: 'Now there is one final choice to make.',
  prompt: 'What would you most like your money to make possible?',
  dimension: 'Your goal'
};

export type Goal = {
  id: string;
  title: string;
  description: string;
  /** Points this answer adds to each quality of the money profile. */
  profile: Points;
  /** The subject of the future image. */
  subject: string;
  /** Portrait-focused subject placing the visitor's face clearly inside their future scene. */
  portraitSubject: string;
  /** Used in sentences: "your hope for ___". */
  phrase: string;
};

export const GOALS: Goal[] = [
  { id: 'home', title: 'A home of my own', description: 'Somewhere that is truly yours.', profile: { family: 2, security: 1 }, subject: 'a welcoming family home with its door open', portraitSubject: 'a medium portrait of the visitor standing warmly in the sunlit open doorway of their welcoming family home', phrase: 'a home of your own' },
  { id: 'travel', title: 'Seeing the world', description: 'Places, people and stories still to discover.', profile: { lifestyle: 3 }, subject: 'a traveller on the path towards a far horizon', portraitSubject: 'a medium portrait of the visitor as a traveller looking out along a scenic path towards a glowing distant horizon', phrase: 'seeing the world' },
  { id: 'education', title: 'My children’s education', description: 'Opening every door for the next generation.', profile: { family: 2, planning: 1 }, subject: 'a child stepping into a bright library', portraitSubject: 'a warm medium portrait of the visitor standing proudly beside a bright, sunlit library archway filled with books', phrase: 'your children’s education' },
  { id: 'freedom', title: 'Financial freedom', description: 'The calm of knowing you are ready for anything.', profile: { security: 2, planning: 1 }, subject: 'a calm figure resting before an open horizon', portraitSubject: 'a serene medium portrait of the visitor resting peacefully before a wide, open golden horizon', phrase: 'financial freedom' },
  { id: 'business', title: 'A business of my own', description: 'Building something with your name on it.', profile: { growth: 3 }, subject: 'a thriving shopfront of their own', portraitSubject: 'a confident medium portrait of the visitor standing proudly at the entrance of a thriving shopfront of their own', phrase: 'a business of your own' },
  { id: 'giving', title: 'Giving back', description: 'Making a difference beyond yourself.', profile: { family: 3 }, subject: 'a community gathered around a shared table', portraitSubject: 'a warm medium portrait of the visitor welcoming loved ones beside a lively, lantern-lit community table', phrase: 'giving back' }
];

/** Answers: 'ch1'…'ch5' hold a choice id (A–F); 'final' holds a goal id. */
export type Answers = Record<string, string>;
export const STEPS = 6;
export const CHAPTERS = 5;
export const chapterKey = (eraId: number) => `ch${eraId}`;

export type MadeChoice = { eraId: EraId; era: Era; choice: Choice; effect: ChoiceEffect };

/** The decisions made so far, in chapter order. */
export function madeChoices(answers: Answers): MadeChoice[] {
  return ERA_IDS.flatMap(eraId => {
    const era = ERAS[eraId - 1];
    const choice = era.choices.find(c => c.id === answers[chapterKey(eraId)]);
    return choice ? [{ eraId, era, choice, effect: EFFECTS[eraId][choice.id] }] : [];
  });
}

export const chosenGoal = (answers: Answers) => GOALS.find(g => g.id === answers.final);

export type PortraitDetail = { label: string; detail: string };

/** Image details decided so far, in the order they were made. */
export function portraitDetails(answers: Answers): PortraitDetail[] {
  const details = madeChoices(answers).map(m => ({ label: CHAPTER_DIMENSIONS[m.eraId], detail: m.effect.shape }));
  const goal = chosenGoal(answers);
  if (goal) details.push({ label: FINAL_QUESTION.dimension, detail: goal.subject });
  return details;
}

/** Every possible answer at each step, in order: the five chapters, then the final reflection. */
const STEP_OPTIONS: Points[][] = [
  ...ERA_IDS.map(id => Object.values(EFFECTS[id]).map(e => e.profile)),
  GOALS.map(g => g.profile)
];

/** Distribution of each quality's raw total across every possible journey (all answers equally likely). */
const DISTRIBUTIONS: Record<Quality, number[]> = Object.fromEntries(QUALITIES.map(q => {
  let dist = [1];
  for (const options of STEP_OPTIONS) {
    const next: number[] = [];
    dist.forEach((p, total) => options.forEach(o => { const v = total + (o[q] || 0); next[v] = (next[v] || 0) + p / options.length; }));
    dist = Array.from(next, v => v || 0);
  }
  return [q, dist];
})) as Record<Quality, number[]>;

function rawProfile(answers: Answers): Record<Quality, number> {
  const raw = Object.fromEntries(QUALITIES.map(q => [q, 0])) as Record<Quality, number>;
  const goal = chosenGoal(answers);
  for (const points of [...madeChoices(answers).map(m => m.effect.profile), ...(goal ? [goal.profile] : [])]) {
    for (const q of QUALITIES) raw[q] += points[q] || 0;
  }
  return raw;
}

/**
 * The money profile on a 0–100 scale. A score is the share of all possible journeys that score lower
 * on that quality (ties count half), so 85 means "more than 85% of journeys". This keeps the five
 * qualities comparable even though some come up more often in the answers than others.
 */
export function characterProfile(answers: Answers): Record<Quality, number> {
  const raw = rawProfile(answers);
  return Object.fromEntries(QUALITIES.map(q => {
    const dist = DISTRIBUTIONS[q];
    const below = dist.slice(0, raw[q]).reduce((a, b) => a + b, 0);
    return [q, Math.round(100 * (below + (dist[raw[q]] || 0) / 2))];
  })) as Record<Quality, number>;
}

function correlation(a: number[], b: number[]) {
  const mean = (v: number[]) => v.reduce((x, y) => x + y, 0) / v.length;
  const ma = mean(a), mb = mean(b);
  let num = 0, da = 0, db = 0;
  a.forEach((_, i) => { num += (a[i] - ma) * (b[i] - mb); da += (a[i] - ma) ** 2; db += (b[i] - mb) ** 2; });
  return da && db ? num / Math.sqrt(da * db) : 0;
}

/** Personas (by era) ranked by how closely the money profile's pattern matches each persona's pattern. */
export function rankEras(answers: Answers): EraId[] {
  const profile = characterProfile(answers);
  const values = QUALITIES.map(q => profile[q]);
  const fit = Object.fromEntries(ERA_IDS.map(id => [id, correlation(values, QUALITIES.map(q => ERA_PATTERNS[id][q]))])) as Record<EraId, number>;
  return [...ERA_IDS].sort((a, b) => fit[b] - fit[a] || a - b);
}

export type CharacterProfile = {
  era: Era;
  eraId: EraId;
  archetype: (typeof ARCHETYPES)[EraId];
  goal: Goal;
  /** The money profile, 0–100 per quality. */
  scores: Record<Quality, number>;
  /** The highest-scoring quality. */
  topQuality: Quality;
  coreQuality: string;
  /** How the answers shaped the image, built only from the answer-to-image mapping. */
  explanation: string[];
  details: PortraitDetail[];
  imagePrompt: string;
  /** Prompt variant tailored for integrating the visitor's face photo into the final artwork. */
  photoImagePrompt: string;
};

export function buildProfile(answers: Answers): CharacterProfile | null {
  const made = madeChoices(answers);
  const goal = chosenGoal(answers);
  if (made.length < CHAPTERS || !goal) return null;

  const [eraId] = rankEras(answers);
  const era = ERAS[eraId - 1];
  const archetype = ARCHETYPES[eraId];
  const details = portraitDetails(answers);
  const scores = characterProfile(answers);
  const topQuality = QUALITIES.reduce((best, q) => scores[q] > scores[best] ? q : best);

  const e = (id: EraId) => made[id - 1].effect;
  const explanation = [
    `Your ${e(3).quality} inspired ${e(3).shape}, and your ${e(1).quality} became ${e(1).shape}.`,
    `Your ${e(2).quality} set the scene in ${e(2).shape}, while your ${e(4).quality} brought ${e(4).shape}.`,
    `Your ${e(5).quality} gave it ${e(5).shape}, and your hope for ${goal.phrase} became the heart of the picture.`
  ];

  const imagePrompt = [
    `An image of ${goal.subject}, in this artistic style: ${era.style}.`,
    `Include ${e(1).shape} as a meaningful symbol.`,
    `Setting: ${e(2).shape}.`,
    `The central figure has ${e(3).shape}.`,
    `Colour and light: ${e(4).shape}.`,
    `Composition: ${e(5).shape}.`,
    'Hopeful, dignified mood. No text, numbers, logos, banknotes or currency symbols.'
  ].join(' ');

  const photoImagePrompt = [
    `A museum-quality portrait artwork depicting ${goal.portraitSubject}, painted in this artistic style: ${era.style}.`,
    `The visitor from the reference photo is the clear central subject, framed from the chest up with ${e(3).shape}.`,
    `Include ${e(1).shape} as a meaningful symbol in the scene.`,
    `Background setting: ${e(2).shape}.`,
    `Colour and light: ${e(4).shape}.`,
    `Composition: ${e(5).shape}.`,
    'Hopeful, dignified mood. No text, numbers, logos, banknotes or currency symbols.'
  ].join(' ');

  return { era, eraId, archetype, goal, scores, topQuality, coreQuality: QUALITY_LABELS[topQuality], explanation, details, imagePrompt, photoImagePrompt };
}

/** Image prompt for a chapter's journey artwork: the decision, painted in that chapter's era. */
export function chapterArtPrompt(m: MadeChoice) {
  return `In this artistic style: ${m.era.style}. The scene: ${m.era.scene} The decision: ${m.choice.title.toLowerCase()} (${m.choice.description.replace(/\.$/, '')}). Visual focus: ${m.effect.shape}. No text, numbers, logos, banknotes or close-up faces.`;
}
