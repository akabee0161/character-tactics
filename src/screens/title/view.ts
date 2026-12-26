import { LOGICAL_W } from '../../render/viewport';
import { NEW_BTN, CONTINUE_BTN, SOUND_BTN } from './layout';
import { INK, button, clear } from '../shared/widgets';

export function drawTitle(ctx: CanvasRenderingContext2D, hasSave: boolean, soundOn: boolean): void {
  clear(ctx);
  ctx.fillStyle = INK;
  ctx.font = '40px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('ロランと 誓いの 騎士団', LOGICAL_W / 2, 260);
  ctx.font = '22px sans-serif';
  ctx.fillText('仲間と ともに', LOGICAL_W / 2, 320);
  ctx.fillText('王国を 取り戻そう', LOGICAL_W / 2, 352);
  ctx.textAlign = 'left';
  button(ctx, NEW_BTN, '最初から', true, true);
  button(ctx, CONTINUE_BTN, '続きから', hasSave);
  button(ctx, SOUND_BTN, soundOn ? '音 あり' : '音 なし');
}
