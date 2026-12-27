import type { Rect } from '../../core/types';

export const NEXT_BTN: Rect = { x: 120, y: 700, w: 300, h: 76 };

/** リザルトの仲間の行。2列×4行（最大 8 人） */
export function resultSlot(index: number): Rect {
  return { x: 20 + (index % 2) * 260, y: 306 + Math.floor(index / 2) * 92, w: 240, h: 84 };
}
