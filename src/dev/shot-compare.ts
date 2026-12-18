import type { Rgba } from '../engine/png-node';

export type PixelDiff = { sameSize: boolean; diffPixels: number };

/** 2 枚の画を画素ごとに比べる。大きさが違うときは画素を比べない（diffPixels は 0） */
export function comparePixels(a: Rgba, b: Rgba): PixelDiff {
  if (a.width !== b.width || a.height !== b.height) return { sameSize: false, diffPixels: 0 };
  let diffPixels = 0;
  for (let i = 0; i < a.width * a.height; i++) {
    const o = i * 4;
    if (a.data[o] !== b.data[o] || a.data[o + 1] !== b.data[o + 1] || a.data[o + 2] !== b.data[o + 2] || a.data[o + 3] !== b.data[o + 3]) {
      diffPixels++;
    }
  }
  return { sameSize: true, diffPixels };
}
