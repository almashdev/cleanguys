// Photos of a quote request in the browser: made smaller first (which also drops the location a phone writes into them).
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
