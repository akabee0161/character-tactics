import { imageFor } from './images';
import type { ImageCache } from './images';

/** 灰色にした顔。画像ごとに 1 度だけ作る（ctx.filter は Safari で効かないので、重ね方で色を抜く） */
const cache = new Map<string, HTMLCanvasElement>();

function grayOf(images: ImageCache, name: string): HTMLCanvasElement | null {
  const hit = cache.get(name);
  if (hit) return hit;
  const img = imageFor(images, name);
  if (img === null) return null;
  const size = (img as HTMLImageElement).naturalWidth;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const g = c.getContext('2d');
  if (g === null) return null;
  g.drawImage(img, 0, 0);
  // 色を抜いて暗くし、最後に顔の形（透明な所）を元に戻す
  g.globalCompositeOperation = 'saturation';
  g.fillStyle = '#808080';
  g.fillRect(0, 0, size, size);
  g.globalCompositeOperation = 'multiply';
  g.fillStyle = '#a0a0a0';
  g.fillRect(0, 0, size, size);
  g.globalCompositeOperation = 'destination-in';
  g.drawImage(img, 0, 0);
  cache.set(name, c);
  return c;
}

/** 灰色の顔を描く。x・y は左上。読み込みが終わるまでは何も描かない */
export function drawGrayFace(
  ctx: CanvasRenderingContext2D, images: ImageCache, name: string | null, x: number, y: number, size: number,
): void {
  const img = name === null ? null : grayOf(images, name);
  if (img === null) return;
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, x, y, size, size);
  ctx.restore();
}
