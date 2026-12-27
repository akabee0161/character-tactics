import { itemsOnField } from '../../core/events';
import type { BattleState } from '../../core/types';
import { itemPos } from '../../engine/schema/stage-items';
import { nowMs } from '../clock';
import { bob, drawIcon } from '../icons';
import { itemIcon } from '../item-icon';
import { mapToLogical } from '../viewport';
import { COLORS } from './palette';

const ICON_PX = 26;

/** 落ちているアイテム。明滅する光の輪の上に、金色の記号が浮かぶ */
export function drawItemMarks(ctx: CanvasRenderingContext2D, state: BattleState): void {
  for (const item of itemsOnField(state)) {
    const p = mapToLogical(itemPos(item, state.grid.cell));
    const glow = 0.5 + 0.5 * Math.sin(nowMs() / 260);
    const light = ctx.createRadialGradient(p.x, p.y, 2, p.x, p.y, 26);
    light.addColorStop(0, `rgba(255, 236, 160, ${0.55 + 0.3 * glow})`);
    light.addColorStop(1, 'rgba(255, 236, 160, 0)');
    ctx.fillStyle = light;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 26, 0, Math.PI * 2);
    ctx.fill();
    const x = p.x - ICON_PX / 2;
    const y = p.y - ICON_PX / 2 - bob(5);
    // 明るい地面でも形が読めるよう、暗い影を下に敷く
    drawIcon(ctx, itemIcon(item.id), x + 1.5, y + 1.5, ICON_PX, 'rgba(40, 24, 0, 0.75)');
    drawIcon(ctx, itemIcon(item.id), x, y, ICON_PX, COLORS.goal);
  }
}
