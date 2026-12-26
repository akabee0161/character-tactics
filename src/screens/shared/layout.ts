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
export const CARD_CLOSE_BTN: Rect = { x: 170, y: 696, w: 200, h: 56 };

/** ステージに出る敵の一覧。見出しの下に行を 64px ずつ並べ、下端の中央に閉じるボタン */
export const ENEMY_LIST: Rect = { x: 30, y: 200, w: 480, h: 520 };
export function enemyListRow(index: number): Rect {
  return { x: ENEMY_LIST.x + 12, y: ENEMY_LIST.y + 64 + index * 64, w: ENEMY_LIST.w - 24, h: 60 };
}
export const ENEMY_LIST_CLOSE_BTN: Rect = { x: ENEMY_LIST.x + (ENEMY_LIST.w - 200) / 2, y: ENEMY_LIST.y + ENEMY_LIST.h - 64, w: 200, h: 52 };

/** 敵の一覧に並べられる行の数。最後の行の下端が「閉じる」ボタンに届かない最大の行数（ステージの敵の種類はこれ以下） */
export const ENEMY_LIST_MAX_ROWS: number =
  Math.floor((ENEMY_LIST_CLOSE_BTN.y - (enemyListRow(0).y + enemyListRow(0).h)) / 64) + 1;

/**
 * 出撃の一覧。見出し・説明の下に 3 列の枠の並び（見える範囲は SORTIE_LIST_VIEW）、その下に断りの文、下寄りの中央に「決める」。
 * 15 枠（5 行）までは収まり、16 人目からは枠の並びだけを縦に送る（見出し・断りの文・「決める」は動かない）
 */
export const SORTIE_SHEET: Rect = { x: 12, y: 120, w: 516, h: 640 };
export const SORTIE_LIST_VIEW: Rect = { x: SORTIE_SHEET.x + 2, y: SORTIE_SHEET.y + 84, w: SORTIE_SHEET.w - 4, h: 418 };
/** 出撃の一覧の枠。scrollY は縦に送った量（送らなければ 0）。見える範囲の外にある枠は、押しても当たらない */
export function sortieSlot(index: number, scrollY = 0): Rect {
  return { x: SORTIE_SHEET.x + 8 + (index % 3) * 168, y: SORTIE_SHEET.y + 90 + Math.floor(index / 3) * 80 - scrollY, w: 160, h: 74 };
}
/** 候補が count 人のとき、縦に送れる最大の量。収まるなら 0。最後の枠の下に 6px の余白を残す */
export function sortieScrollMax(count: number): number {
  if (count <= 0) return 0;
  const last = sortieSlot(count - 1, 0);
  return Math.max(0, last.y + last.h + 6 - (SORTIE_LIST_VIEW.y + SORTIE_LIST_VIEW.h));
}
/** 枠の右下の「強さ」ボタン（押すとその仲間のカード） */
export function sortieStrengthBtn(slot: Rect): Rect {
  return { x: slot.x + slot.w - 58, y: slot.y + slot.h - 32, w: 52, h: 26 };
}
/**
 * 「強さ」ボタンの当たり判定。見た目（sortieStrengthBtn、52×26）は小さいので、上・左・下に広げる。
 * 枠の右下の半分程度までにとどめ、枠そのもの（入れる・外す）を押せる場所を残す。枠の中に収まる
 */
export function sortieStrengthHit(slot: Rect): Rect {
  const w = 80;
  const h = 44;
  return { x: slot.x + slot.w - w, y: slot.y + slot.h - h, w, h };
}
/** 断りの文を出す行（枠の並びの見える範囲 SORTIE_LIST_VIEW の下と「決める」の間）の中心の y */
export const SORTIE_MESSAGE_Y = 642;
export const SORTIE_DECIDE_BTN: Rect = { x: SORTIE_SHEET.x + (SORTIE_SHEET.w - 200) / 2, y: 690, w: 200, h: 56 };
