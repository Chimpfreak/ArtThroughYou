import type { EraId } from './quiz';

export const ERA_COLOURS = ['#b5642f', '#1f5a7a', '#c2582e', '#c79a3e', '#5b4bb5'];

/** Marks on the personal collection cards, one per era: zigzag, diamond, circle, wave, four-point star. */
export const COLLECTION_MARKS = [
  'M6 30 L18 18 L26 26 L38 14',
  'M22 6 L38 22 L22 38 L6 22 Z',
  'M22 6 A16 16 0 1 1 21.99 6 Z',
  'M4 24 Q11 12 18 22 T32 22 T42 18',
  'M22 4 Q24 20 40 22 Q24 24 22 40 Q20 24 4 22 Q20 20 22 4 Z'
];

const ERA_GRADIENTS: Record<EraId, [string, string]> = {
  1: ['#4a2c1c', '#b5642f'],
  2: ['#0f3550', '#5f8ea8'],
  3: ['#7a2f22', '#d98a42'],
  4: ['#245b85', '#c79a3e'],
  5: ['#35335f', '#7a63c7']
};

function hashSeed(text: string): number {
  let seed = 0;
  for (const ch of text) seed = (seed * 17 + ch.charCodeAt(0)) % 100;
  return seed;
}

/** Offline stand-in portrait used in demo mode or when image generation fails. */
export function makeFallbackPortrait(eraId: EraId, caption: string, seedText: string) {
  const c = ERA_COLOURS[eraId - 1];
  const seed = hashSeed(seedText);
  const shapes = eraId === 1 ? `<path d="M110 260 Q160 80 240 180 T390 180"/><path d="M190 230 l30 -45 30 45"/><circle cx="300" cy="140" r="36"/>`
    : eraId === 2 ? `<path d="M100 90 H400 V330 H100 Z"/><path d="M140 280 L250 100 L360 280 Z"/><circle cx="250" cy="180" r="42"/>`
    : eraId === 3 ? `<path d="M90 330 L180 90 L330 90 L410 330 Z"/><path d="M170 300 Q250 100 330 300"/><circle cx="250" cy="145" r="38"/>`
    : eraId === 4 ? `<path d="M60 250 Q140 90 220 220 T420 180"/><circle cx="155" cy="135" r="60"/><path d="M80 300 Q210 230 400 310"/>`
    : `<circle cx="250" cy="205" r="110"/><path d="M250 55 L300 205 L250 355 L200 205 Z"/><path d="M100 205 L250 155 L400 205 L250 255 Z"/>`;
  const safeCaption = caption.replace(/[<>&"]/g, '');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 500 500"><defs><linearGradient id="g" x1="0" x2="1" y1="0" y2="1"><stop stop-color="${c}"/><stop offset="1" stop-color="#201b1a"/></linearGradient><filter id="n"><feTurbulence type="fractalNoise" baseFrequency=".7" numOctaves="3"/><feColorMatrix values=".4 0 0 0 0 .3 .2 0 0 0 .2 0 .2 0 0 0 0 0 .13 0"/></filter></defs><rect width="500" height="500" fill="url(#g)"/><g transform="translate(0 30)" fill="none" stroke="#f1d8a5" stroke-width="${eraId === 1 ? 13 : 5}" stroke-linecap="round" stroke-linejoin="round" opacity=".9">${shapes}</g><g fill="#f4dfb9" opacity=".7"><circle cx="${seed + 65}" cy="70" r="5"/><circle cx="${seed + 355}" cy="410" r="8"/></g><rect width="500" height="500" filter="url(#n)" opacity=".22"/><text x="250" y="465" font-family="Georgia" font-size="15" letter-spacing="2" text-anchor="middle" fill="#fff1d8" opacity=".8">${safeCaption}</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/** Offline stand-in artwork for one of the five era chapters when AI generation is skipped or unavailable. */
export function makeFallbackChapterArt(eraId: EraId, choiceTitle: string, seedText: string) {
  const [from, to] = ERA_GRADIENTS[eraId];
  const seed = hashSeed(seedText);
  const mark = COLLECTION_MARKS[eraId - 1];
  const safeTitle = choiceTitle.replace(/[<>&"]/g, '').slice(0, 34).toUpperCase();
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400"><defs><linearGradient id="cg" x1="0" x2="1" y1="0" y2="1"><stop stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs><rect width="400" height="400" fill="url(#cg)"/><circle cx="200" cy="186" r="118" fill="none" stroke="#f5e3bf" stroke-width="1.2" opacity=".32"/><circle cx="${80 + (seed % 70)}" cy="${70 + (seed % 50)}" r="4" fill="#f5e3bf" opacity=".55"/><circle cx="${270 + (seed % 70)}" cy="${270 + (seed % 50)}" r="6" fill="#f5e3bf" opacity=".45"/><g transform="translate(112 98) scale(4)" fill="none" stroke="#f8e7c5" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${mark}"/></g><text x="200" y="366" font-family="Georgia" font-size="12" letter-spacing="1.6" text-anchor="middle" fill="#fff1d8" opacity=".86">${safeTitle}</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
