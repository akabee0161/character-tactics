import { LOGICAL_W } from '../../render/viewport';
import { RETRY_BTN, TO_SELECT_BTN } from './layout';
import { INK, button, clear } from '../shared/widgets';

export function drawDefeat(ctx: CanvasRenderingContext2D): void {
  clear(ctx);
  ctx.fillStyle = INK;
  ctx.font = '32px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('仲間を 守れなかった', LOGICAL_W / 2, 320);
  ctx.textAlign = 'left';
  button(ctx, RETRY_BTN, 'もう一度', true, true);
  button(ctx, TO_SELECT_BTN, 'ステージを 選ぶ');
}
