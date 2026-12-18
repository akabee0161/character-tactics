import type { Rect } from '../../core/types';

/** 配置の場面の上段。出撃を選べるときだけ、左を「出撃を 選ぶ」・右を「始める」に分ける（合わせて MESSAGE_BAR の幅） */
export const SORTIE_BTN: Rect = { x: 8, y: 788, w: 220, h: 68 };
export const START_BTN: Rect = { x: 236, y: 788, w: 296, h: 68 };

/** 配置の画面の勝ちの条件の札（守り切る・殲滅）。マップの一番上に置く（x は左右中央）。高さと幅 */
export const CONDITION_CARD_H = 64;
export const CONDITION_CARD_TOP = 56;
export const CONDITION_CARD_X = 50;
export const CONDITION_CARD_W = 440;

/**
 * 札の上端の y。マップの一番上（CONDITION_CARD_TOP）から下へ探し、敵の足元（画面の座標）の絵（足元から上へ 36、下へ 4）と
 * 重ならない最初の位置を返す。札は配置の線（maxBottom）より上に収める（線より下は仲間の開始位置で、隠さない）。
 * どこも空いていなければ一番上（敵の上に重なる）
 */
export function conditionCardY(foes: ReadonlyArray<{ x: number; y: number }>, maxBottom: number): number {
  for (let y = CONDITION_CARD_TOP; y + CONDITION_CARD_H <= maxBottom; y += 4) {
    const hit = foes.some((f) => (
      f.x + 20 > CONDITION_CARD_X && f.x - 20 < CONDITION_CARD_X + CONDITION_CARD_W
      && f.y + 4 > y && f.y - 36 < y + CONDITION_CARD_H
    ));
    if (!hit) return y;
  }
  return CONDITION_CARD_TOP;
}
