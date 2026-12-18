import type { Registry } from '../../engine/registry';
import type { BattleState } from '../../core/types';
import { defOrFallback } from '../def-fallback';
import { frameFor, stateOf } from '../anim';
import type { AnimStore } from '../anim';
import { MAP_ORIGIN, mapToLogical } from '../viewport';

/** ?debug のときだけ。各ユニットの足元の下に、今のモーション名とコマ番号を出す */
export function drawDebugOverlay(
  ctx: CanvasRenderingContext2D, reg: Registry, state: BattleState, anim: AnimStore, label: string,
): void {
  ctx.save();
  ctx.font = '10px monospace';
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  for (const u of state.units) {
    if (u.retired) continue;
    const sheet = defOrFallback(reg, u.defId).sprites.map;
    if (sheet === null) continue;
    const frame = frameFor(anim, u.uid, sheet, state.time);
    const feet = mapToLogical(u.pos);
    ctx.fillText(`${stateOf(anim, u.uid, state.time)} ${frame.col}`, feet.x, feet.y + 12);
  }
  ctx.textAlign = 'left';
  ctx.fillText(label, 4, MAP_ORIGIN.y + 12);
  ctx.restore();
}
