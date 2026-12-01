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
