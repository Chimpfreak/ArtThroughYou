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
