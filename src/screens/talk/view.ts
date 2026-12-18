import { lookupSpeaker } from '../../engine/registry';
import type { Registry } from '../../engine/registry';
import { fallbackDef } from '../../render/def-fallback';
import type { ImageCache } from '../../render/images';
import { FACE_PX, drawFace } from '../../render/sprites';
import { LOGICAL_H, LOGICAL_W } from '../../render/viewport';
import { TALK_BODY_X, TALK_FONT, TALK_LINE_H, TALK_PAD, TALK_WINDOW } from '../shared/layout';
import { SKIP_BTN } from './layout';
import { button, panel } from '../shared/widgets';
import { currentSpeaker, pageCount, visibleLines } from '../shared/talk-state';
import type { TalkState } from '../shared/talk-state';

/** 会話フェーズのウィンドウ。背景のマップは呼び出し側が先に描いておく */
export function drawTalk(
  ctx: CanvasRenderingContext2D,
  reg: Registry,
  state: TalkState,
  canSkip: boolean,
  images: ImageCache,
): void {
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

  if (canSkip) button(ctx, SKIP_BTN, '飛ばす');

  const r = TALK_WINDOW;
  panel(ctx, r, '#f7f3e6');

  const speaker = currentSpeaker(state);
  // 地の文は顔の丸も名前も出さず、本文を左端から描く
  const bodyX = r.x + (speaker === null ? TALK_PAD : TALK_BODY_X);

  if (speaker !== null) {
    const info = lookupSpeaker(reg, speaker) ?? fallbackDef(speaker);
    drawFace(ctx, { x: r.x + 54, y: r.y + 60 }, FACE_PX.large / 2, info, images);
    ctx.fillStyle = '#1a1a1a';
    ctx.font = '20px sans-serif';
    ctx.fillText(info.name, bodyX, r.y + 34);
  }

  ctx.fillStyle = '#1a1a1a';
  ctx.font = TALK_FONT;
  visibleLines(state).forEach((line, i) => {
    ctx.fillText(line, bodyX, r.y + 74 + i * TALK_LINE_H);
  });

  ctx.font = '18px sans-serif';
  ctx.fillStyle = '#666';
  ctx.textAlign = 'right';
  if (pageCount(state) > 1) {
    ctx.fillText(`${state.page + 1} / ${pageCount(state)}`, r.x + r.w - 20, r.y + r.h - 18);
  } else {
    ctx.fillText('タップで 次へ', r.x + r.w - 20, r.y + r.h - 18);
  }
  ctx.textAlign = 'left';
}
