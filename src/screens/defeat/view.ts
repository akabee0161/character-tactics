import { LOGICAL_W } from '../../render/viewport';
import { BTN } from '../../ui/layout';
import { INK, button, clear } from '../shared/widgets';

export function drawDefeat(ctx: CanvasRenderingContext2D): void {
  clear(ctx);
  ctx.fillStyle = INK;
  ctx.font = '32px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('仲間を 守れなかった', LOGICAL_W / 2, 320);
  ctx.textAlign = 'left';
  button(ctx, BTN.retry, 'もう一度', true, true);
  button(ctx, BTN.toSelect, 'ステージを 選ぶ');
}
