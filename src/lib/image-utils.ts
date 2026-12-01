import type { EraId } from './quiz';

const ERA_PREVIEW_PALETTES: Record<EraId, { bg: string; tint: string; shadow: string; gold: string }> = {
  1: { bg: '#3e2315', tint: 'rgba(181, 100, 47, 0.34)', shadow: 'rgba(32, 18, 12, 0.84)', gold: '#f1d8a5' },
  2: { bg: '#0f2d44', tint: 'rgba(31, 90, 122, 0.34)', shadow: 'rgba(12, 29, 44, 0.84)', gold: '#e9d8b5' },
  3: { bg: '#5d241b', tint: 'rgba(194, 88, 46, 0.32)', shadow: 'rgba(42, 18, 14, 0.84)', gold: '#f4dfb9' },
  4: { bg: '#1e4260', tint: 'rgba(199, 154, 62, 0.30)', shadow: 'rgba(20, 33, 61, 0.84)', gold: '#f5e1a8' },
  5: { bg: '#27244d', tint: 'rgba(91, 75, 181, 0.34)', shadow: 'rgba(20, 18, 46, 0.86)', gold: '#ebe2ff' }
};

/**
 * Prepares an artwork data URL for storage in the Exhibit.
 * SVG preview artworks are kept untouched (they are tiny and crisp);
 * raster images are resized/compressed to keep Exhibit loads snappy.
 */
export async function prepareExhibitImage(dataUrl: string, maxDimension = 960, quality = 0.84): Promise<string> {
  if (!dataUrl || dataUrl.startsWith('data:image/svg+xml')) return dataUrl;
  if (typeof window === 'undefined' || typeof document === 'undefined') return dataUrl;

  return new Promise(resolve => {
    const img = new Image();
    img.onload = () => {
      try {
        const scale = Math.min(1, maxDimension / Math.max(img.width || 1, img.height || 1));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) { resolve(dataUrl); return; }
        ctx.drawImage(img, 0, 0, width, height);
        const compressed = canvas.toDataURL('image/jpeg', quality);
        resolve(compressed.length < dataUrl.length ? compressed : dataUrl);
      } catch {
        resolve(dataUrl);
      }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

/**
 * Center-crops an uploaded image file to a 480x480 square JPEG data URL tuned for FLUX.2 Klein reference input.
 */
export async function cropPhotoFileToSquare(file: File, size = 480): Promise<string> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const side = Math.min(img.width, img.height);
        const sx = (img.width - side) / 2;
        const sy = Math.max(0, (img.height - side) * 0.35);
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas unavailable');
        ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);
        URL.revokeObjectURL(objectUrl);
        resolve(canvas.toDataURL('image/jpeg', 0.9));
      } catch (err) {
        URL.revokeObjectURL(objectUrl);
        reject(err);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('That photo could not be read. Please try a JPG, PNG or WebP image.'));
    };
    img.src = objectUrl;
  });
}

/**
 * Captures a centered, front-camera mirrored 480x480 square JPEG from a live video element.
 */
export function captureVideoFrameToSquare(video: HTMLVideoElement, size = 480, mirror = true): string {
  const vw = video.videoWidth || 640;
  const vh = video.videoHeight || 480;
  const side = Math.min(vw, vh);
  const sx = (vw - side) / 2;
  const sy = (vh - side) / 2;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not access image canvas.');
  ctx.save();
  if (mirror) {
    ctx.translate(size, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(video, sx, sy, side, side, 0, 0, size, size);
  ctx.restore();
  return canvas.toDataURL('image/jpeg', 0.9);
}

/**
 * Builds an era-styled preview portrait integrating the visitor's actual face photo
 * when AI generation is in demo mode or unavailable (so visitors always see themselves in the final picture).
 */
export async function makeStyledPhotoPreview(
  photoDataUrl: string,
  eraId: EraId,
  archetypeTitle: string,
  goalTitle: string
): Promise<string | null> {
  if (typeof window === 'undefined' || typeof document === 'undefined') return null;
  const palette = ERA_PREVIEW_PALETTES[eraId];

  return new Promise(resolve => {
    const img = new Image();
    img.onload = () => {
      try {
        const size = 768;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) { resolve(null); return; }

        // Deep era backdrop
        const bgGrad = ctx.createLinearGradient(0, 0, size, size);
        bgGrad.addColorStop(0, palette.bg);
        bgGrad.addColorStop(1, '#141926');
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, size, size);

        // Visitor photo drawn full-bleed with painterly contrast & subtle era colour grading
        ctx.save();
        ctx.filter = eraId === 1 ? 'sepia(0.32) contrast(1.08) saturate(1.12)'
          : eraId === 2 ? 'contrast(1.06) saturate(0.92) brightness(0.98)'
          : eraId === 3 ? 'sepia(0.22) saturate(1.18) contrast(1.08)'
          : eraId === 4 ? 'sepia(0.18) contrast(1.06) brightness(1.02)'
          : 'contrast(1.08) saturate(1.14)';
        const side = Math.min(img.width, img.height);
        ctx.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, size, size);
        ctx.restore();

        // Warm era colour glaze
        ctx.fillStyle = palette.tint;
        ctx.fillRect(0, 0, size, size);

        // Museum vignette so the visitor's face glows at center
        const vig = ctx.createRadialGradient(size * 0.5, size * 0.44, size * 0.16, size * 0.5, size * 0.5, size * 0.68);
        vig.addColorStop(0, 'rgba(0,0,0,0)');
        vig.addColorStop(0.65, 'rgba(14,18,28,0.22)');
        vig.addColorStop(1, palette.shadow);
        ctx.fillStyle = vig;
        ctx.fillRect(0, 0, size, size);

        // Archival golden framing lines & orbital arc
        ctx.strokeStyle = palette.gold;
        ctx.globalAlpha = 0.65;
        ctx.lineWidth = 1.5;
        ctx.strokeRect(28, 28, size - 56, size - 56);
        ctx.globalAlpha = 0.34;
        ctx.beginPath();
        ctx.arc(size * 0.5, size * 0.46, size * 0.37, 0, Math.PI * 2);
        ctx.stroke();

        // Subtle caption bar at bottom
        const bottomGrad = ctx.createLinearGradient(0, size * 0.72, 0, size);
        bottomGrad.addColorStop(0, 'rgba(14,18,28,0)');
        bottomGrad.addColorStop(1, 'rgba(14,18,28,0.82)');
        ctx.globalAlpha = 1;
        ctx.fillStyle = bottomGrad;
        ctx.fillRect(0, size * 0.72, size, size * 0.28);

        ctx.fillStyle = palette.gold;
        ctx.textAlign = 'center';
        ctx.font = '600 18px Georgia, serif';
        ctx.fillText(goalTitle.toUpperCase(), size / 2, size - 68);
        ctx.globalAlpha = 0.8;
        ctx.font = '13px monospace';
        ctx.fillText(archetypeTitle.toUpperCase(), size / 2, size - 44);

        resolve(canvas.toDataURL('image/jpeg', 0.88));
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = photoDataUrl;
  });
}
