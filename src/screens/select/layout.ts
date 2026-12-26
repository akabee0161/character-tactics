import type { Rect } from '../../core/types';

/**
 * ステージ一覧の見える範囲。ここでクリップして中身をスクロールさせる。
 * 下端は rosterSlot(0) の上に収める（仲間一覧は下に固定で出す）
 */
export const STAGE_LIST_VIEW: Rect = { x: 0, y: 140, w: 540, h: 480 };

/** 音のあり・なし。見出しの右 */
export const SOUND_BTN: Rect = { x: 400, y: 68, w: 116, h: 44 };

/** ステージ選択ボタン。2れつ×なんぎょうの グリッド */
export function stageSlot(index: number): Rect {
  const col = index % 2;
  const row = Math.floor(index / 2);
  return { x: 20 + col * 260, y: 160 + row * 140, w: 240, h: 120 };
}

/** ステージ一覧の中身の高さ。STAGE_LIST_VIEW の上端から最終行の下端まで */
export function stageListContentH(count: number): number {
  if (count <= 0) return 0;
  const last = stageSlot(count - 1);
  return last.y + last.h - STAGE_LIST_VIEW.y;
}

/**
 * ステージ選択の下に出す仲間の一覧の見える範囲。上に見出しを出す。
 * 15 人（5 行）までは収まり、16 人目からは縦に送る
 */
export const ROSTER_VIEW: Rect = { x: 0, y: 652, w: 540, h: 278 };

/** 仲間の一覧の枠。3 列。scrollY は縦に送った量（送らなければ 0） */
export function rosterSlot(index: number, scrollY: number): Rect {
  return { x: 12 + (index % 3) * 174, y: ROSTER_VIEW.y + Math.floor(index / 3) * 56 - scrollY, w: 168, h: 50 };
}

/** 仲間が count 人のとき、縦に送れる最大の量。収まるなら 0 */
export function rosterScrollMax(count: number): number {
  if (count <= 0) return 0;
  const last = rosterSlot(count - 1, 0);
  return Math.max(0, last.y + last.h - (ROSTER_VIEW.y + ROSTER_VIEW.h));
}

/** ステージの枠の中の「敵を 見る」ボタン。下寄りの中央 */
export function enemyBtnIn(slot: Rect): Rect {
  return { x: slot.x + 50, y: slot.y + 72, w: 140, h: 36 };
}
