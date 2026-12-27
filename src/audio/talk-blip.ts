/** 会話の文字送りに合わせて鳴らす短い音の決まり（純ロジック） */
import { BLIP_KINDS } from '../engine/schema/units';
import type { BlipKind } from '../engine/schema/units';

export { BLIP_KINDS };
export type { BlipKind };

/** 高さ（Hz）。低い順に、敵・年配の男性・若い男性・年配の女性・若い女性・子ども（依頼者が試聴して決めた） */
export const BLIP_HZ: Record<BlipKind, number> = {
  foe: 131, elderMan: 196, man: 330, elderWoman: 415, woman: 523, child: 698,
};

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
