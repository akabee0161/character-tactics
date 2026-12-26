import type { Rect } from '../../core/types';

/**
 * 2 つ以上の画面が使う位置。1 つの画面だけが使う位置は、その画面のフォルダの layout.ts に置く
 */

/** 下パネルの上端。マップ領域(MAP_ORIGIN.y + 23行 × 32px)の直下 */
export const BOTTOM_PANEL_Y = 786;

/**
 * 下パネルの上段。配置フェーズは「始める」ボタン、戦闘中はセリフ欄として使う。
 * 押す場所・読む場所がフェーズで動かないほうが覚えやすい
 */
export const MESSAGE_BAR: Rect = { x: 8, y: 788, w: 524, h: 68 };

/** 会話ウィンドウ。論理解像度 540×945 の下寄りに置く */
export const TALK_WINDOW = { x: 20, y: 645, w: 500, h: 260 } as Rect;
/** 本文の描き始め（話者の顔の丸のぶん右へ寄せる）。地の文では TALK_PAD を使う */
export const TALK_BODY_X = 100;
export const TALK_PAD = 24;
export const TALK_LINE_H = 34;
export const TALK_MAX_LINES = 4;
export const TALK_FONT = '24px sans-serif';

/** 戦闘中の下パネルのポートレート。8枠を 1 段に並べる */
export function portraitSlot(index: number): Rect {
  return { x: 4 + index * 66, y: 858, w: 64, h: 80 };
}

/**
 * ポートレートの中でクラス（役割）を出す場所。
 * 画像・プレースホルダの文字・テストの3者が必ずこの1本を見る。
 * 別々に持つと、画像を入れたときだけ位置がずれる。
 * 16px のアイコンを等倍で、枠の右上に置く
 */
export function roleBadgeIn(slot: Rect): Rect {
  return { x: slot.x + slot.w - 20, y: slot.y + 6, w: 16, h: 16 };
}

/** ポートレートの HP バー。顔の下に置く。技のゲージは 1px 下 */
export function hpBarIn(slot: Rect): Rect {
  return { x: slot.x + 6, y: slot.y + 56, w: slot.w - 12, h: 7 };
}

/** 能力の札（仲間・敵・レベルアップで共通）。画面の中ほどに重ねる */
export const STAT_CARD: Rect = { x: 30, y: 130, w: 480, h: 640 };
/** カードの右上の × */
export const CARD_CLOSE_BTN: Rect = { x: 442, y: 142, w: 56, h: 56 };
/** レベルアップのカードの下の ▶（戦闘に戻る） */
export const LEVELUP_NEXT_BTN: Rect = { x: 170, y: 684, w: 200, h: 70 };

/** ステージに出る敵の一覧の行の間隔と、並べられる行の数の上限（ステージの敵の種類はこれ以下） */
const ENEMY_ROW_STEP = 74;
export const ENEMY_LIST_MAX_ROWS = 6;
/** 敵の一覧の箱。見出しの下に行を並べ、高さは敵の種類の数に合わせる */
export function enemyListBox(count: number): Rect {
  return { x: 30, y: 200, w: 480, h: 86 + count * ENEMY_ROW_STEP };
}
export function enemyListRow(index: number): Rect {
  return { x: 48, y: 278 + index * ENEMY_ROW_STEP, w: 444, h: 66 };
}
/** 敵の一覧の右上の × */
export const ENEMY_LIST_CLOSE_BTN: Rect = { x: 442, y: 212, w: 56, h: 56 };

/**
 * 出撃の一覧。見出し（上限の数の丸）の下に 3 列の枠の並び（見える範囲は SORTIE_LIST_VIEW）、下寄りの中央に「決める」。
 * 15 枠（5 行）までは収まり、16 人目からは枠の並びだけを縦に送る（見出し・「決める」は動かない）
 */
export const SORTIE_SHEET: Rect = { x: 12, y: 110, w: 516, h: 660 };
export const SORTIE_LIST_VIEW: Rect = { x: SORTIE_SHEET.x + 2, y: 178, w: SORTIE_SHEET.w - 4, h: 484 };
/** 出撃の一覧の枠。scrollY は縦に送った量（送らなければ 0）。見える範囲の外にある枠は、押しても当たらない */
export function sortieSlot(index: number, scrollY = 0): Rect {
  return { x: SORTIE_SHEET.x + 8 + (index % 3) * 168, y: 184 + Math.floor(index / 3) * 94 - scrollY, w: 160, h: 88 };
}
/** 候補が count 人のとき、縦に送れる最大の量。収まるなら 0。最後の枠の下に 6px の余白を残す */
export function sortieScrollMax(count: number): number {
  if (count <= 0) return 0;
  const last = sortieSlot(count - 1, 0);
  return Math.max(0, last.y + last.h + 6 - (SORTIE_LIST_VIEW.y + SORTIE_LIST_VIEW.h));
}
/** 枠の右下の虫めがね（押すとその仲間のカード） */
export function sortieStrengthBtn(slot: Rect): Rect {
  return { x: slot.x + slot.w - 50, y: slot.y + slot.h - 40, w: 44, h: 34 };
}
/**
 * 虫めがねの当たり判定。見た目（sortieStrengthBtn、44×34）は小さいので、上・左・下に広げる。
 * 枠の右下の半分程度までにとどめ、枠そのもの（入れる・外す）を押せる場所を残す。枠の中に収まる
 */
export function sortieStrengthHit(slot: Rect): Rect {
  const w = 80;
  const h = 50;
  return { x: slot.x + slot.w - w, y: slot.y + slot.h - h, w, h };
}
export const SORTIE_DECIDE_BTN: Rect = { x: SORTIE_SHEET.x + (SORTIE_SHEET.w - 200) / 2, y: 682, w: 200, h: 72 };

/** 村をたずねる画面の箱。村を選ぶ段（picking）は低く、仲間を選ぶ段は 18 人（4 列 × 5 行）が収まる高さ */
export function visitBox(picking: boolean): Rect {
  return picking ? { x: 30, y: 270, w: 480, h: 290 } : { x: 12, y: 110, w: 516, h: 660 };
}
export function visitCloseBtn(box: Rect): Rect {
  return { x: box.x + box.w - 68, y: box.y + 12, w: 56, h: 56 };
}
/** 村を選ぶ段の枠。count か所を横に並べて中央に寄せる */
export function visitVillageSlot(index: number, count: number): Rect {
  const box = visitBox(true);
  const w = Math.min(190, (box.w - 40 - (count - 1) * 20) / count);
  const left = box.x + (box.w - count * w - (count - 1) * 20) / 2;
  return { x: left + index * (w + 20), y: box.y + 84, w, h: 176 };
}
/** 仲間を選ぶ段の枠。4 列 */
export function visitMemberSlot(index: number): Rect {
  return { x: 24 + (index % 4) * 125, y: 218 + Math.floor(index / 4) * 108, w: 117, h: 100 };
}
