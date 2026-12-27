import { lookupDef } from '../../engine/registry';
import type { Registry } from '../../engine/registry';
import { drawGrayFace } from '../../render/gray-face';
import { drawIcon } from '../../render/icons';
import type { ImageCache } from '../../render/images';
import { RETRY_BTN, TO_SELECT_BTN } from './layout';
import { clear, envOf, iconButton } from '../shared/widgets';

/** 負け。灰色で傾いたロランの顔と割れた盾。回る矢印で挑み直し、地図でステージ選択へ */
export function drawDefeat(ctx: CanvasRenderingContext2D, reg: Registry, images: ImageCache): void {
  clear(ctx);
  ctx.save();
  ctx.translate(270, 320);
  ctx.rotate((-8 * Math.PI) / 180);
  drawGrayFace(ctx, images, lookupDef(reg, 'roran')?.sprites.face ?? null, -120, -120, 240);
  ctx.restore();
  drawIcon(ctx, 'brokenShield', 330, 370, 110, '#8fc3f0');
  const env = envOf(reg, images);
  iconButton(ctx, env, RETRY_BTN, [{ icon: 'retry', size: 54 }], 'main');
  iconButton(ctx, env, TO_SELECT_BTN, [{ icon: 'map', size: 46 }]);
}
