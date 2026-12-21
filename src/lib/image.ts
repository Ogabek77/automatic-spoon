import { post } from './api';

const loadImage = (file: File): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('bad_image'));
    };
    img.src = url;
  });

/**
 * Resizes and compresses a photo in the browser (center-cropped to the given aspect),
 * then uploads it. Returns the stored image id.
 */
export const uploadPhoto = async (file: File, opts: { max?: number; aspect?: number } = {}) => {
  const max = opts.max ?? 1080;
  const img = await loadImage(file);
  let sx = 0;
  let sy = 0;
  let sw = img.naturalWidth;
  let sh = img.naturalHeight;
  if (opts.aspect) {
    const want = opts.aspect;
    if (sw / sh > want) {
      const w = Math.round(sh * want);
      sx = Math.round((sw - w) / 2);
      sw = w;
    } else {
      const h = Math.round(sw / want);
      sy = Math.round((sh - h) / 2);
      sh = h;
    }
  }
  const scale = Math.min(1, max / Math.max(sw, sh));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(sw * scale);
  canvas.height = Math.round(sh * scale);
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
  let data = '';
  for (const q of [0.84, 0.74, 0.62, 0.5]) {
    data = canvas.toDataURL('image/webp', q);
    if (!data.startsWith('data:image/webp')) data = canvas.toDataURL('image/jpeg', q);
    if (data.length * 0.75 < 900_000) break;
  }
  const { id } = await post<{ id: string }>('/api/admin/upload', { data });
  return id;
};

export const pickFile = (accept = 'image/*'): Promise<File | null> =>
  new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.onchange = () => resolve(input.files?.[0] || null);
    input.click();
  });
