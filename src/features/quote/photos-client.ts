// Photos of a quote request in the browser: made smaller first (which also drops the location a phone writes into them),
// then sent one by one with the request's private token.
const MAX_SIDE = 2000;
export const UNREADABLE = 'could not be read here. Choose a JPG or PNG, or send it by email.';

/** A JPEG no longer than 2000 px on its long side, or null when this browser cannot read the picture. */
export async function shrinkPhoto(file: File): Promise<File | null> {
  try {
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      const k = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
      const g = c.getContext('2d');
      if (!g) return null;
      g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
      g.drawImage(img, 0, 0, c.width, c.height);
      const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/jpeg', 0.82));
      return blob ? new File([blob], 'photo.jpg', { type: 'image/jpeg' }) : null;
    } finally { URL.revokeObjectURL(url); }
  } catch { return null; }
}

export async function sendPhoto(token: string, file: File): Promise<{ ok: true; photos: number } | { ok: false; message: string }> {
  const f = new FormData();
  f.append('token', token); f.append('file', file);
  try {
    const r = await fetch('/api/quote-request/photos', { method: 'POST', body: f });
    const j = (await r.json()) as { ok: boolean; photos?: number; message?: string };
    return j.ok ? { ok: true, photos: j.photos ?? 0 } : { ok: false, message: j.message ?? 'The photo could not be saved. Try again.' };
  } catch { return { ok: false, message: 'The photo was not sent. Check your connection and try again.' }; }
}
