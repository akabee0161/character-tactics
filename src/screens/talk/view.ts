import { lookupSpeaker } from '../../engine/registry';
import type { Registry } from '../../engine/registry';
import { fallbackDef } from '../../render/def-fallback';
import { bob, drawIcon } from '../../render/icons';
import type { ImageCache } from '../../render/images';
import { FACE_PX, drawFace } from '../../render/sprites';
import { LOGICAL_H, LOGICAL_W } from '../../render/viewport';
import { TALK_BODY_X, TALK_FONT, TALK_LINE_H, TALK_PAD, TALK_WINDOW } from '../shared/layout';
import { SKIP_BTN } from './layout';
import { envOf, iconButton, panel } from '../shared/widgets';
import { currentSpeaker, visibleLines } from '../shared/talk-state';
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

  if (canSkip) iconButton(ctx, envOf(reg, images), SKIP_BTN, [{ icon: 'skip', size: 34 }]);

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

  // 押すと続く印
  drawIcon(ctx, 'down', r.x + r.w - 50, r.y + r.h - 48 + bob(8), 32, '#8c6a1c');
}
