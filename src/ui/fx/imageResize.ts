// Photos for «Отчёты» are shrunk on the device: long side 1280 px, JPEG ~0.8, aim for ≤ 300 KB (bridge spec §7).
// They live in Firestore as data URLs, so the size matters (a document holds at most 1 MiB).

export function fitWithin(w: number, h: number, max: number): { w: number; h: number } {
  const k = Math.min(1, max / Math.max(w, h));
  return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) };
}

/** Decoded size in bytes of a base64 data URL. */
export function dataUrlBytes(url: string): number {
  const b64 = url.slice(url.indexOf(',') + 1);
  const pad = b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0;
  return (b64.length * 3) / 4 - pad;
}

/** Encodes at `quality`, then lowers it in 0.1 steps down to 0.5 until the result fits `budget` bytes. */
export async function encodeWithinBudget(encode: (q: number) => Promise<string>, quality: number, budget: number): Promise<string> {
  let q = quality;
  let out = await encode(q);
  while (dataUrlBytes(out) > budget && q > 0.5 + 1e-9) {
    q = Math.round((q - 0.1) * 10) / 10;
    out = await encode(q);
  }
  return out;
}

const blobToDataUrl = (b: Blob) => new Promise<string>((resolve, reject) => {
  const r = new FileReader();
  r.onload = () => resolve(String(r.result));
  r.onerror = () => reject(r.error ?? new Error('read failed'));
  r.readAsDataURL(b);
});

type Drawable = { src: CanvasImageSource; width: number; height: number; close(): void };

async function load(file: Blob): Promise<Drawable> {
  if (typeof createImageBitmap === 'function') {
    try { const b = await createImageBitmap(file); return { src: b, width: b.width, height: b.height, close: () => b.close() }; } catch { /* fall back to <img> */ }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return { src: img, width: img.naturalWidth, height: img.naturalHeight, close: () => {} };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** A picture file → JPEG data URL that fits `max` × `max` and, if it can, `budget` bytes. */
export async function resizeToJpeg(file: Blob, max = 1280, quality = 0.8, budget = 300_000): Promise<string> {
  const img = await load(file);
  const { w, h } = fitWithin(img.width, img.height, max);
  let encode: (q: number) => Promise<string>;
  if (typeof OffscreenCanvas !== 'undefined') {
    const c = new OffscreenCanvas(w, h);
    c.getContext('2d')!.drawImage(img.src, 0, 0, w, h);
    encode = async (q) => blobToDataUrl(await c.convertToBlob({ type: 'image/jpeg', quality: q }));
  } else {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    c.getContext('2d')!.drawImage(img.src, 0, 0, w, h);
    encode = async (q) => c.toDataURL('image/jpeg', q);
  }
  img.close();
  return encodeWithinBudget(encode, quality, budget);
}
