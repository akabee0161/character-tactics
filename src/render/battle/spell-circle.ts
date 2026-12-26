import type { BattleState } from '../../core/types';
import { nowMs } from '../clock';
import { mapToLogical } from '../viewport';
import { COLORS } from './palette';

/** 縁の明滅の周期（ミリ秒） */
const BLINK_MS = 500;

/**
 * 予告の赤い丸。地面の上・ユニットの下に描く。内側の濃い円がシム時刻で広がり、縁に届いたら落ちる
 * （戦闘が止まっている間は広がらない）。波の警告の印と見分けるため、文字は出さない
 */
export function drawSpellCircle(ctx: CanvasRenderingContext2D, state: BattleState): void {
  const spell = state.spell;
  if (spell === null) return;
  const p = mapToLogical(spell.pos);
  const circle = (r: number): void => {
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
  };
  const progress = Math.max(0, Math.min(1, (state.time - spell.startedAt) / (spell.landsAt - spell.startedAt)));

  ctx.save();
  ctx.fillStyle = COLORS.spellArea;
  circle(spell.radius);
  ctx.fill();
  ctx.fillStyle = COLORS.spellCharge;
  circle(spell.radius * progress);
  ctx.fill();
  // 色だけに頼らない: 太い縁と白い外周を明滅させる
  ctx.globalAlpha = 0.8 + 0.2 * Math.sin((nowMs() / BLINK_MS) * Math.PI * 2);
  ctx.strokeStyle = COLORS.spellEdge;
  ctx.lineWidth = 5;
  circle(spell.radius);
  ctx.stroke();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  circle(spell.radius + 3.5);
  ctx.stroke();
  ctx.restore();
}
