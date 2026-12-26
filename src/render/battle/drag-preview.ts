import type { Registry } from '../../engine/registry';
import type { Vec2 } from '../../core/types';
import { defOrFallback } from '../def-fallback';
import type { ImageCache } from '../images';
import { STILL } from '../anim';
import { bodyCenter, drawHalf, drawMapUnit } from '../sprites';
import { mapToLogical } from '../viewport';
import { COLORS } from './palette';
import { UNIT_R } from './units';

/** ドラッグ中に、離したらどうなるかを先に見せる */
export function drawDragPreview(
  ctx: CanvasRenderingContext2D,
  reg: Registry,
  fromMap: Vec2,
  toMap: Vec2,
  defId: string,
  blocked: boolean,
  images: ImageCache,
): void {
  const a = mapToLogical(fromMap);
  const b = mapToLogical(toMap);
  const def = defOrFallback(reg, defId);
  const color = blocked ? COLORS.hpEnemy : def.color;

  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 5]);
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
  ctx.setLineDash([]);

  // b は離した地点＝そこに立ったときの足元
  const body = bodyCenter(b, def, UNIT_R);
  ctx.globalAlpha = 0.5;
  drawMapUnit(ctx, body, UNIT_R, def, images, STILL);
  ctx.globalAlpha = 1;

  if (blocked) {
    const half = drawHalf(def, UNIT_R);
    ctx.strokeStyle = COLORS.hpEnemy;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(body.x, body.y, half + 3, 0, Math.PI * 2);
    ctx.stroke();
  }
}
