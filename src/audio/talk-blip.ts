/** 会話の文字送りに合わせて鳴らす短い音の決まり（純ロジック） */
import { BLIP_KINDS } from '../engine/schema/units';
import type { BlipKind } from '../engine/schema/units';

export { BLIP_KINDS };
export type { BlipKind };

/** 高さ（Hz）。男性は低く、女性は高く、子どもは一番高い */
export const BLIP_HZ: Record<BlipKind, number> = { deep: 150, low: 220, high: 440, child: 660 };

/** 鳴らさない文字 */
const SILENT = ' 　、。！？…';

/** 表示が before 文字から after 文字へ進んだ間に鳴らすか。2 文字に 1 回（番号が偶数の文字）、空白と約物では鳴らさない */
export function shouldBlip(page: readonly string[], before: number, after: number): boolean {
  const text = page.join('');
  for (let i = Math.floor(before); i < Math.min(Math.floor(after), text.length); i++) {
    if (i % 2 === 0 && !SILENT.includes(text[i]!)) return true;
  }
  return false;
}
