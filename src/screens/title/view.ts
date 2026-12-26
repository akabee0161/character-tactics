import type { Registry } from '../../engine/registry';
import { lookupDef } from '../../engine/registry';
import { drawGrayFace } from '../../render/gray-face';
import type { ImageCache } from '../../render/images';
import { drawInline } from '../../render/inline';
import { LOGICAL_H, LOGICAL_W } from '../../render/viewport';
import { CONFIRM_BACK_BTN, CONFIRM_BOX, CONFIRM_ERASE_BTN, MAIN_BTN, NEW_BTN, SOUND_BTN } from './layout';
import { INK, clear, envOf, iconButton, roundPanel, soundButton } from '../shared/widgets';

/** タイトルに並べる 4 人（最初からいる仲間） */
const FACES = ['roran', 'ines', 'mist', 'gau'];

export function drawTitle(
  ctx: CanvasRenderingContext2D, reg: Registry, images: ImageCache, hasSave: boolean, soundOn: boolean, confirmNew: boolean,
): void {
  clear(ctx);
  const env = envOf(reg, images);
  ctx.fillStyle = INK;
  ctx.font = '42px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('ロランと 誓いの 騎士団', LOGICAL_W / 2, 230, LOGICAL_W - 40);
  ctx.textAlign = 'left';
  drawInline(ctx, env, FACES.map((face) => ({ face, size: 104 })), { x: LOGICAL_W / 2, cy: 342, gap: 10, align: 'center' });
  if (hasSave) {
    iconButton(ctx, env, MAIN_BTN, [{ icon: 'play', size: 44 }, { text: '続きから', px: 30 }], 'main');
    iconButton(ctx, env, NEW_BTN, [{ text: '最初から', px: 22 }], 'quiet');
  } else {
    iconButton(ctx, env, MAIN_BTN, [{ icon: 'play', size: 44 }, { text: '最初から', px: 30 }], 'main');
  }
  soundButton(ctx, env, SOUND_BTN, soundOn);
  if (confirmNew) drawConfirm(ctx, reg, images);
}

/** セーブを消す前の確認。灰色になった 4 人の顔と、短い言葉 */
function drawConfirm(ctx: CanvasRenderingContext2D, reg: Registry, images: ImageCache): void {
  const env = envOf(reg, images);
  ctx.fillStyle = 'rgba(8, 12, 16, 0.72)';
  ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
  roundPanel(ctx, CONFIRM_BOX, '#16202a', INK, 3, 14);
  FACES.forEach((id, i) => {
    drawGrayFace(ctx, images, lookupDef(reg, id)?.sprites.face ?? null, LOGICAL_W / 2 - 136 + i * 70, CONFIRM_BOX.y + 26, 62);
  });
  drawInline(ctx, env, [{ text: '今までの冒険が消えるよ', px: 26, color: INK }], { x: LOGICAL_W / 2, cy: CONFIRM_BOX.y + 132, align: 'center' });
  iconButton(ctx, env, CONFIRM_BACK_BTN, [{ text: 'もどる', px: 26 }], 'main');
  iconButton(ctx, env, CONFIRM_ERASE_BTN, [{ text: '消して始める', px: 22 }], 'quiet');
}
