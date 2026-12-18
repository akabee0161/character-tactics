import { MESSAGE_BAR } from '../shared/layout';
import { wrapText } from '../shared/talk-state';

/** 戦闘中のセリフ欄（MESSAGE_BAR を使う）の文字 */
export const SPEECH_FONT_PX = 18;
export const SPEECH_LINE_H = 22;
/** セリフ欄に出す最大行数。これを超える行は切る */
export const SPEECH_MAX_LINES = 2;
/** 本文の描き始め（顔のぶん右へ寄せる） */
export const SPEECH_BODY_X = 76;
/** 本文の折り返し幅。MESSAGE_BAR から顔と右の余白を引いた残り */
const SPEECH_CONTENT_W = MESSAGE_BAR.w - SPEECH_BODY_X - 12;

/**
 * 幅の見積り。measureText は使わない（レイアウト側が描画コンテキストを持たないため）。
 * 半角は全角の半分で数える。「Lv3」のような半角混在を全角前提で数えると幅を
 * 過大に見積もり、入るはずの行が折り返される
 */
const measure = (t: string): number => {
  let w = 0;
  for (const ch of t) w += /^[\x20-\x7e]$/.test(ch) ? SPEECH_FONT_PX / 2 : SPEECH_FONT_PX;
  return w;
};

/**
 * セリフ欄に実際に描く行。描画はこの1本を通す。
 * 別々に折り返すと箱から文字がはみ出す
 */
export function speechLines(text: string): string[] {
  return wrapText(text, measure, SPEECH_CONTENT_W);
}
