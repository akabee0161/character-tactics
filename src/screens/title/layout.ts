import type { Rect } from '../../core/types';

/** 音のあり・なし（スピーカーの絵） */
export const SOUND_BTN: Rect = { x: 456, y: 30, w: 60, h: 60 };
/** 一番大きいボタン。セーブがあれば「続きから」、無ければ「最初から」 */
export const MAIN_BTN: Rect = { x: 90, y: 480, w: 360, h: 110 };
/** セーブがあるときの「最初から」。押し間違えないよう小さくする */
export const NEW_BTN: Rect = { x: 150, y: 630, w: 240, h: 64 };

/** セーブを消す前の確認の箱と、2 つのボタン */
export const CONFIRM_BOX: Rect = { x: 50, y: 330, w: 440, h: 300 };
export const CONFIRM_BACK_BTN: Rect = { x: 80, y: 520, w: 170, h: 76 };
export const CONFIRM_ERASE_BTN: Rect = { x: 290, y: 520, w: 170, h: 76 };
