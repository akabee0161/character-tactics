import { mistRate } from '../../core/damage';
import type { BattleState } from '../../core/types';
import { nowMs } from '../clock';
import { defOrFallback } from '../def-fallback';
import { bodyCenter, drawHalf } from '../sprites';
import { mapToLogical } from '../viewport';
import { UNIT_R } from './units';

const PUFFS = 11;

/**
 * 黒い霧の守り。守りの残っている敵を、ゆっくり回る黒い霧の玉でつつむ。破るアイテムが増えるほど薄くなり、そろうと消える。
 * 体の上・HPバーの下に描く
 */
export function drawMist(ctx: CanvasRenderingContext2D, state: BattleState): void {
  for (const u of state.units) {
    if (u.side !== 'enemy' || u.retired || u.hp <= 0) continue;
    const rate = mistRate(state, u);
    if (rate === 1) continue;
    const def = defOrFallback(state.reg, u.defId);
    const c = bodyCenter(mapToLogical(u.pos), def, UNIT_R);
    const half = drawHalf(def, UNIT_R);
    const strength = Math.max(0.45, 0.85 - rate * 2);
    const t = nowMs() / 1000;
    for (let i = 0; i < PUFFS; i++) {
      const a = (i / PUFFS) * Math.PI * 2 + t * (i % 2 === 0 ? 0.7 : -0.5);
      const far = half * (0.75 + 0.3 * Math.sin(t * 1.3 + i * 2.1));
      const x = c.x + Math.cos(a) * far;
      const y = c.y + Math.sin(a) * far * 0.9;
      const r = half * 0.62;
      const g = ctx.createRadialGradient(x, y, 1, x, y, r);
      g.addColorStop(0, `rgba(24, 8, 40, ${strength})`);
      g.addColorStop(0.6, `rgba(58, 24, 88, ${strength * 0.55})`);
      g.addColorStop(1, 'rgba(58, 24, 88, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
