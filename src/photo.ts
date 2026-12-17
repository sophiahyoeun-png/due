import { photoTooBig } from './logic/rules';

/** Shrink a photo to ~1000px wide JPEG (quality 0.6) and return it as base64 text. */
export async function shrinkPhoto(file: File, maxWidth = 1000, quality = 0.6): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    const scale = Math.min(1, maxWidth / img.naturalWidth);
    const w = Math.round(img.naturalWidth * scale);
    const h = Math.round(img.naturalHeight * scale);
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    const data = canvas.toDataURL('image/jpeg', quality);
    if (photoTooBig(data)) throw new Error('This photo is too big even after shrinking. Try another one.');
    return data;
  } catch (e) {
    if (e instanceof Error && e.message.startsWith('This photo')) throw e;
    throw new Error('Could not read this photo. Try a JPG or PNG.');
  } finally {
    URL.revokeObjectURL(url);
  }
}
