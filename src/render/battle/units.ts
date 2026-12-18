import { bondSupporters } from '../../core/bonds';
import { isFunbaruActive } from '../../core/combat';
import { playerUnits } from '../../core/sim';
import { statsForLevel } from '../../core/state';
import type { Registry } from '../../engine/registry';
import type { BattleState, Unit, Vec2 } from '../../core/types';
import { drawBuffMarks, activeBuffs } from '../buff-marks';
import type { ActiveBuffs } from '../buff-marks';
import { defOrFallback } from '../def-fallback';
import type { ImageCache } from '../images';
import { STILL, frameFor } from '../anim';
import type { AnimFrame, AnimStore } from '../anim';
import { bodyCenter, drawHalf, drawMapUnit } from '../sprites';
import type { SpriteDef } from '../sprites';
import { mapToLogical } from '../viewport';
import { KNOCKBACK_DURATION, displayLift, displayPos, isBlinkVisible } from '../effects';
import type { EffectState } from '../effects';
import { COLORS } from './palette';

export const UNIT_R = 11;

/** 倍率（hpScale）を掛ける前の、レベル成長込みの最大 HP から見た目の半径を導く。ID を直書きしない */
function unscaledMaxHp(reg: Registry, unit: Unit): number {
  const def = reg.enemies.get(unit.defId);
  return def ? statsForLevel(def, unit.level, 1).maxHp : unit.maxHp;
}

function enemyRadius(maxHp: number): number {
  return maxHp >= 40 ? UNIT_R + 3 : UNIT_R;
}

export function drawBonds(ctx: CanvasRenderingContext2D, state: BattleState): void {
  ctx.lineWidth = 3;
  ctx.strokeStyle = COLORS.bond;
  const units = playerUnits(state);
  const supportersList = units.map((u) => ({ id: u.defId, pos: u.pos, retired: u.retired, uid: u.uid }));
  for (const unit of units) {
    if (unit.engagedWith === null) continue;
    for (const s of bondSupporters(state.reg, unit.uid, unit.defId, unit.pos, supportersList)) {
      const other = units.find((u) => u.uid === s.uid);
      if (!other) continue;
      const a = bodyCenter(mapToLogical(unit.pos), defOrFallback(state.reg, unit.defId), UNIT_R);
      const b = bodyCenter(mapToLogical(other.pos), defOrFallback(state.reg, other.defId), UNIT_R);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      drawHeart(ctx, { x: b.x, y: b.y - 20 });
    }
  }
}

function drawHeart(ctx: CanvasRenderingContext2D, p: Vec2): void {
  ctx.fillStyle = '#ff9ec4';
  ctx.beginPath();
  ctx.arc(p.x - 3, p.y, 3.5, 0, Math.PI * 2);
  ctx.arc(p.x + 3, p.y, 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(p.x - 6.2, p.y + 1);
  ctx.lineTo(p.x, p.y + 8);
  ctx.lineTo(p.x + 6.2, p.y + 1);
  ctx.fill();
}

function drawHpBar(
  ctx: CanvasRenderingContext2D, p: Vec2, half: number, ratio: number, color: string,
): void {
  const w = 26;
  ctx.fillStyle = COLORS.hpBack;
  ctx.fillRect(p.x - w / 2, p.y - half - 9, w, 4);
  ctx.fillStyle = color;
  ctx.fillRect(p.x - w / 2, p.y - half - 9, w * Math.max(0, Math.min(1, ratio)), 4);
}

/** 飛行のユニットの絵を持ち上げる高さ（px） */
export const FLYING_LIFT = 5;

/** 点滅中の倒れた仲間。コマは今の frameFor のまま、体だけを描く */
function drawFallenUnit(
  ctx: CanvasRenderingContext2D, reg: Registry, unit: Unit, effects: EffectState,
  images: ImageCache, anim: AnimStore, time: number,
): void {
  const def = defOrFallback(reg, unit.defId);
  const foot = mapToLogical(displayPos(effects, unit.uid, unit.pos));
  const p = bodyCenter(foot, def, UNIT_R);
  const sheet = def.sprites.map;
  const frame = sheet === null ? STILL : frameFor(anim, unit.uid, sheet, time);
  drawMapUnit(ctx, p, UNIT_R, def, images, frame);
}

export function drawUnits(
  ctx: CanvasRenderingContext2D,
  reg: Registry,
  state: BattleState,
  selected: string | null,
  effects: EffectState,
  images: ImageCache,
  anim: AnimStore,
  phase: 'all' | 'bodies' | 'marks',
): void {
  for (const unit of state.units) {
    if (unit.retired && !effects.lingering.has(unit.uid)) {
      // 倒れた仲間は、その場で点滅してから消える（HP バー・旗・印は描かない）
      // 暗いステージは体を膜の下（'bodies'）で描く。膜の上の回（'marks'）には描かない
      if (phase === 'marks') continue;
      const blink = effects.fallen.get(unit.uid);
      if (blink === undefined || !isBlinkVisible(blink)) continue;
      drawFallenUnit(ctx, reg, unit, effects, images, anim, state.time);
      continue;
    }
    const isAlly = unit.side === 'player';
    const kb = effects.knockback.get(unit.uid);
    const kbOffset = kb
      ? { x: kb.dir.x * (kb.ttl / KNOCKBACK_DURATION) * 6, y: kb.dir.y * (kb.ttl / KNOCKBACK_DURATION) * 6 }
      : { x: 0, y: 0 };
    const def = defOrFallback(reg, unit.defId);
    const radius = isAlly ? UNIT_R : enemyRadius(unscaledMaxHp(reg, unit));
    // unit.pos は足元。絵と、絵に付いて回る HPバー・旗・リングは絵の中心を基準に置く
    const shown = displayPos(effects, unit.uid, unit.pos);
    const foot = mapToLogical({ x: shown.x + kbOffset.x, y: shown.y + kbOffset.y });
    const p = bodyCenter(foot, def, radius);
    const lift = displayLift(effects, unit.uid);
    if (lift > 0) {
      // 飛んでいる間は足元に影を落とし、絵と HPバーなどを持ち上げる
      if (phase !== 'marks') {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
        ctx.beginPath();
        ctx.ellipse(foot.x, foot.y, radius * 0.8, radius * 0.35, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      p.y -= lift;
    }
    if (unit.flying) {
      // 飛んでいる印。足元に影を落とし、絵を少し持ち上げる（HPバーなども絵に付いて上がる）
      if (phase !== 'marks') {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
        ctx.beginPath();
        ctx.ellipse(foot.x, foot.y, radius * 0.8, radius * 0.35, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      p.y -= FLYING_LIFT;
    }
    const sheet = def.sprites.map;
    const frame = sheet === null ? STILL : frameFor(anim, unit.uid, sheet, state.time);
    const displayedHp = effects.displayedHp.get(unit.uid) ?? unit.hp;
    drawUnitFigure(ctx, def, p, radius, images, frame, {
      isAlly,
      selected: unit.uid === selected,
      funbaru: isFunbaruActive(unit, state.time),
      neraiuchi: unit.neraiuchiArmed,
      bowCap: unit.bowDamageCap !== null,
      buffs: activeBuffs(unit, state.time),
      hpRatio: displayedHp / unit.maxHp,
    }, phase);
  }
}

/** 絵に付いて回る印の有無。Unit と BattleState を丸ごと渡さずに 1 体ぶんを描くための入力 */
export type FigureMarks = {
  isAlly: boolean;
  selected: boolean;
  funbaru: boolean;
  neraiuchi: boolean;
  /** 弓を通しにくい印 */
  bowCap: boolean;
  buffs: ActiveBuffs;
  hpRatio: number;
};

/**
 * 1 体ぶんの、絵と、絵に付いて回る印（弓の印・旗・選択の輪・踏ん張り・狙い撃ち・強化・HPバー）を描く。
 * p は（持ち上げ済みの）絵の中心。足元の影・跳ぶ技や飛行の持ち上げはここに入れない（絵ではなく地面の印なので drawUnits が持つ）。
 * phase は暗いステージの 'bodies'（体だけ）/ 'marks'（印だけ）の分け方と同じ。unit-view のページもこれで描く
 */
export function drawUnitFigure(
  ctx: CanvasRenderingContext2D,
  def: SpriteDef,
  p: Vec2,
  radius: number,
  images: ImageCache,
  frame: AnimFrame,
  marks: FigureMarks,
  phase: 'all' | 'bodies' | 'marks',
): void {
  // 絵が入ると 22px から 32px になる。HPバーやリングはこの half を基準にする
  const half = drawHalf(def, radius);
  if (phase !== 'marks') {
    drawMapUnit(ctx, p, radius, def, images, frame);
  }
  if (phase === 'bodies') return;
  // 弓を通しにくい印。体ではなく印なので、暗い膜の上に描く（暗くないステージでは体の直後で、これまでと同じ順）
  if (marks.bowCap) {
    ctx.fillStyle = '#c8ccd4';
    ctx.fillRect(p.x - 14, p.y - 8, 5, 16);
  }

  if (marks.isAlly) {
    // 旗(キャラだとわかるように)
    ctx.fillStyle = COLORS.text;
    ctx.fillRect(p.x + half - 2, p.y - half - 6, 2, 10);
    ctx.fillRect(p.x + half, p.y - half - 6, 7, 5);

    if (marks.selected) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.arc(p.x, p.y, half + 10, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  if (marks.funbaru) {
    ctx.strokeStyle = '#ffe27a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(p.x, p.y, half + 4, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (marks.neraiuchi) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, half + 7, 0, Math.PI * 2);
    ctx.stroke();
  }
  drawBuffMarks(ctx, p.x, p.y - half - 12, marks.buffs);
  drawHpBar(ctx, p, half, marks.hpRatio, marks.isAlly ? COLORS.hpAlly : COLORS.hpEnemy);
}
