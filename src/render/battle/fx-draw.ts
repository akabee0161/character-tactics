import type { BattleState, Vec2 } from '../../core/types';
import { drawIcon } from '../icons';
import { FOOT_INSET } from '../sprites';
import { mapToLogical } from '../viewport';
import {
  BOND_PULSE_DURATION, DAMAGE_TEXT_DURATION, DEFEAT_DURATION,
  HEAL_BEAM_DURATION, HEAL_RING_DURATION, HEAL_TEXT_DURATION, HIT_EFFECT_DURATION,
  SPAWN_DURATION, SPELL_BLAST_DURATION,
} from '../effects';
import type { EffectState } from '../effects';
import { SKILL_FX, drawSpark } from '../skill-fx';

// drawEffects 専用。絵入り味方(32px = half 16)に合わせた半径。
// ガルムなど大きいスプライトには追随しない簡易対応。本格対応は Effect に half を持たせる形で別途行う
const EFFECT_R = 16;

/**
 * 絵入り味方（32px）の、足元から絵の中心までの高さ。
 * 位置しか持たない飛翔体とエフェクトは、これで絵の中心の高さへ持ち上げる（EFFECT_R と同じ簡易対応）
 */
const BODY_LIFT = 32 / 2 - FOOT_INSET;

function atBody(v: Vec2): Vec2 {
  return mapToLogical({ x: v.x, y: v.y - BODY_LIFT });
}

/** 飛んでいる矢と魔法。位置はシムが持っているので、ここは見た目だけ */
export function drawProjectiles(ctx: CanvasRenderingContext2D, state: BattleState): void {
  for (const pj of state.projectiles) {
    const p = atBody(pj.pos);
    if (pj.kind === 'bow') {
      const from = atBody(pj.source.pos);
      const dx = p.x - from.x;
      const dy = p.y - from.y;
      const len = Math.hypot(dx, dy) || 1;
      ctx.strokeStyle = '#e8e2d0';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(p.x - (dx / len) * 12, p.y - (dy / len) * 12);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
    } else {
      ctx.fillStyle = '#c07ae0';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(192, 122, 224, 0.5)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 9, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}

export function drawEffects(ctx: CanvasRenderingContext2D, effects: EffectState): void {
  for (const e of effects.items) {
    if ((e.wait ?? 0) > 0) continue;
    switch (e.kind) {
      case 'hit': {
        const p = atBody(e.pos);
        const ratio = Math.max(0, e.ttl / HIT_EFFECT_DURATION);
        if (e.mist) {
          // 黒い霧にはじかれた: 火花の代わりに、紫の輪と盾
          ctx.strokeStyle = `rgba(178, 120, 230, ${ratio})`;
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.arc(p.x, p.y, EFFECT_R + 12 + (1 - ratio) * 8, 0, Math.PI * 2);
          ctx.stroke();
          break;
        }
        ctx.strokeStyle = e.critical ? `rgba(255, 120, 60, ${ratio})` : `rgba(255, 235, 150, ${ratio})`;
        ctx.lineWidth = e.critical ? 4 : 3;
        ctx.beginPath();
        ctx.arc(p.x, p.y, EFFECT_R + (1 - ratio) * (e.critical ? 20 : 14), 0, Math.PI * 2);
        ctx.stroke();
        // 狙い撃ちが当たったときの大きな火花
        if (e.critical) drawSpark(ctx, p, 16 + (1 - ratio) * 20, '255, 200, 90', ratio, 10);
        break;
      }
      case 'damageText': {
        const p = atBody(e.pos);
        const ratio = Math.max(0, e.ttl / DAMAGE_TEXT_DURATION);
        const rise = (1 - ratio) * 20;
        ctx.globalAlpha = ratio;
        if (e.mist) drawIcon(ctx, 'shield', p.x - 28, p.y - EFFECT_R - 28 - rise, 16, '#c79bf0');
        ctx.fillStyle = e.mist ? '#b9a8c8' : e.critical ? '#ff8a3c' : '#ffffff';
        ctx.font = e.critical ? 'bold 18px sans-serif' : '15px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`${e.amount}`, p.x, p.y - EFFECT_R - 14 - rise);
        ctx.globalAlpha = 1;
        ctx.textAlign = 'left';
        break;
      }
      case 'healText': {
        const p = atBody(e.pos);
        const ratio = Math.max(0, e.ttl / HEAL_TEXT_DURATION);
        const rise = (1 - ratio) * 20;
        ctx.globalAlpha = ratio;
        ctx.fillStyle = '#8fffb0';
        ctx.font = '15px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`+${e.amount}`, p.x, p.y - EFFECT_R - 14 - rise);
        ctx.globalAlpha = 1;
        ctx.textAlign = 'left';
        break;
      }
      case 'heal': {
        const p = atBody(e.pos);
        const ratio = Math.max(0, e.ttl / HEAL_RING_DURATION);
        ctx.strokeStyle = `rgba(150, 255, 180, ${ratio})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(p.x, p.y, EFFECT_R + (1 - ratio) * 16, 0, Math.PI * 2);
        ctx.stroke();
        break;
      }
      case 'healBeam': {
        const a = atBody(e.from);
        const b = atBody(e.to);
        const ratio = Math.max(0, e.ttl / HEAL_BEAM_DURATION);
        ctx.strokeStyle = `rgba(180, 255, 200, ${ratio})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
        break;
      }
      case 'skillFx': {
        const draw = SKILL_FX[e.skillId];
        if (!draw) break;
        const t = 1 - Math.max(0, e.ttl) / e.duration;
        ctx.save();
        draw(ctx, {
          ...e,
          from: atBody(e.from), to: atBody(e.to),
          aim: e.aim === null ? null : atBody(e.aim), affected: e.affected.map(atBody),
        }, t);
        ctx.restore();
        break;
      }
      case 'defeat': {
        const p = atBody(e.pos);
        const ratio = Math.max(0, e.ttl / DEFEAT_DURATION);
        ctx.globalAlpha = ratio;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(p.x, p.y, EFFECT_R + (1 - ratio) * 24, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
        break;
      }
      case 'bondPulse': {
        const p = atBody(e.pos);
        const ratio = Math.max(0, e.ttl / BOND_PULSE_DURATION);
        ctx.strokeStyle = `rgba(255, 158, 196, ${ratio})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(p.x, p.y, EFFECT_R + (1 - ratio) * 18, 0, Math.PI * 2);
        ctx.stroke();
        break;
      }
      case 'spawn': {
        const p = atBody(e.pos);
        const ratio = Math.max(0, e.ttl / SPAWN_DURATION);
        // 外から内へ縮む輪。「出てきた」と読めるように
        ctx.strokeStyle = `rgba(255, 90, 90, ${1 - ratio})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(p.x, p.y, EFFECT_R + ratio * 24, 0, Math.PI * 2);
        ctx.stroke();
        break;
      }
      case 'spellBlast': {
        // 丸は足元の当たり判定なので、絵の中心へは持ち上げない。白く光って赤く薄れる
        const p = mapToLogical(e.pos);
        const ratio = Math.max(0, e.ttl / SPELL_BLAST_DURATION);
        const rest = Math.round(255 * ratio * ratio);
        ctx.fillStyle = `rgba(255, ${rest}, ${rest}, ${ratio})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, e.radius, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      default: {
        const _exhaustive: never = e;
        void _exhaustive;
        break;
      }
    }
  }
}
