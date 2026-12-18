import { bondSupporters } from '../core/bonds';
import { isFunbaruActive } from '../core/combat';
import { activeBuffs, drawBuffMarks } from './buff-marks';
import { nowMs } from './clock';
import type { ActiveBuffs } from './buff-marks';
import { playerUnits } from '../core/sim';
import { statsForLevel } from '../core/state';
import { lookupDef } from '../engine/registry';
import type { Registry } from '../engine/registry';
import type { StageDef } from '../engine/schema';
import { imageFor } from './images';
import type { ImageCache } from './images';
import { flicker, lightSources } from './lighting';
import type { LightSource } from './lighting';
import { alertMarks } from './objectives-view';
import { upcomingWarnings } from '../core/spawns';
import { victoryLabel, victoryProgress } from '../ui/objective-text';
import { STILL, frameFor, stateOf } from './anim';
import type { AnimFrame, AnimStore } from './anim';
import { FOOT_INSET, bodyCenter, drawHalf, drawMapUnit, tileSide } from './sprites';
import type { SpriteDef } from './sprites';
import { LOGICAL_H, LOGICAL_W, MAP_ORIGIN, mapToLogical } from './viewport';
import {
  BOND_PULSE_DURATION, DAMAGE_TEXT_DURATION, DEFEAT_DURATION,
  HEAL_BEAM_DURATION, HEAL_RING_DURATION, HEAL_TEXT_DURATION, HIT_EFFECT_DURATION,
  KNOCKBACK_DURATION, SPAWN_DURATION, displayLift, displayPos, isBlinkVisible,
} from './effects';
import type { EffectState } from './effects';
import { SKILL_FX, drawSpark, shakeOffset } from './skill-fx';
import type { BattleState, Unit, Vec2 } from '../core/types';

const COLORS = {
  sea: '#12303f',
  ground: '#3f5d3a',
  rock: '#2b3a44',
  bar: '#101820',
  text: '#f2efe4',
  hpBack: '#000000',
  hpAlly: '#5ad06a',
  hpEnemy: '#d05a5a',
  bond: 'rgba(255, 190, 220, 0.55)',
  goal: '#ffd479',
  alert: '#ff5a5a',
  escort: '#ffd479',
};

export const UNIT_R = 11;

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

const FALLBACK_DEF = { name: '', color: '#888888', role: '', sprites: { role: null, face: null, faceSmall: null, map: null } };

function defOf(reg: Registry, defId: string): { name: string; color: string } & SpriteDef {
  return lookupDef(reg, defId) ?? { ...FALLBACK_DEF, name: defId };
}

/** 倍率（hpScale）を掛ける前の、レベル成長込みの最大 HP から見た目の半径を導く。ID を直書きしない */
function unscaledMaxHp(reg: Registry, unit: Unit): number {
  const def = reg.enemies.get(unit.defId);
  return def ? statsForLevel(def, unit.level, 1).maxHp : unit.maxHp;
}

function enemyRadius(maxHp: number): number {
  return maxHp >= 40 ? UNIT_R + 3 : UNIT_R;
}

export function drawBattle(
  ctx: CanvasRenderingContext2D,
  reg: Registry,
  state: BattleState,
  selected: string | null,
  effects: EffectState,
  escorts: Set<string>,
  images: ImageCache,
  anim: AnimStore,
): void {
  ctx.save();
  ctx.fillStyle = COLORS.sea;
  ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

  // たたき割りの強い揺れ。マップと演出だけをずらし、上のバーは動かさない
  const shake = shakeOf(effects);
  ctx.save();
  ctx.translate(shake.x, shake.y);
  drawTerrain(ctx, state, images);
  drawVisitedVillages(ctx, state);
  if (state.stage.darkness === undefined) {
    drawVictoryMarker(ctx, state.stage);
    drawGoalMarkers(ctx, reg, state, selected);
    drawBonds(ctx, state);
    drawUnits(ctx, reg, state, selected, effects, images, anim, 'all');
  } else {
    // 暗いステージ: 地形とユニットの体に膜をかけ、印・つなぐ線・HPバー・選択の輪は膜の上に描く
    drawUnits(ctx, reg, state, selected, effects, images, anim, 'bodies');
    drawLighting(ctx, state, nowMs());
    drawVictoryMarker(ctx, state.stage);
    drawGoalMarkers(ctx, reg, state, selected);
    drawBonds(ctx, state);
    drawUnits(ctx, reg, state, selected, effects, images, anim, 'marks');
  }
  drawAlertMarks(ctx, reg, state);
  drawPersuasionMarks(ctx, reg, state);
  drawProjectiles(ctx, state);
  drawEscortMarks(ctx, state, escorts);
  drawEffects(ctx, effects);
  drawWaveWarnings(ctx, state);
  ctx.restore();
  drawTopBar(ctx, state);
  ctx.restore();
}

function shakeOf(effects: EffectState): Vec2 {
  let x = 0;
  let y = 0;
  for (const e of effects.items) {
    if (e.kind !== 'skillFx' || (e.wait ?? 0) > 0) continue;
    const o = shakeOffset(e.skillId, 1 - e.ttl / e.duration);
    x += o.x;
    y += o.y;
  }
  return { x, y };
}

function drawTerrain(ctx: CanvasRenderingContext2D, state: BattleState, images: ImageCache): void {
  const { grid, stage } = state;
  for (let i = 0; i < grid.walkable.length; i++) {
    const cx = i % grid.cols;
    const cy = Math.floor(i / grid.cols);
    const p = mapToLogical({ x: cx * grid.cell, y: cy * grid.cell });
    const ch = stage.mapRows[cy]?.[cx];
    const tile = ch === undefined ? null : imageFor(images, stage.legend?.[ch]?.tile ?? null);
    const side = tile === null ? 0 : tileSide(tile);
    if (tile !== null && side > 0 && grid.cell % side === 0) {
      // タイルは拡大せず元の大きさで、1マスに per × per 枚並べる。キャラの絵（等倍）と画素の細かさをそろえるため
      const per = grid.cell / side;
      for (let ty = 0; ty < per; ty++) {
        for (let tx = 0; tx < per; tx++) {
          ctx.drawImage(tile, p.x + tx * side, p.y + ty * side, side, side);
        }
      }
      continue;
    }
    // legend の無いステージと、タイルの読み込み前は単色
    ctx.fillStyle = grid.walkable[i] ? COLORS.ground : COLORS.rock;
    ctx.fillRect(p.x, p.y, grid.cell, grid.cell);
  }
}

/** 訪れた村のマスを暗くして、もう用が済んだと分かるようにする */
function drawVisitedVillages(ctx: CanvasRenderingContext2D, state: BattleState): void {
  const { grid, stage } = state;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  for (const v of stage.villages) {
    if (!state.visited.includes(v.id)) continue;
    const p = mapToLogical({ x: v.col * grid.cell, y: v.row * grid.cell });
    ctx.fillRect(p.x, p.y, grid.cell, grid.cell);
  }
}

/** 説得できる敵の頭上の右寄り（絵の上端の 4px 上）に、黄色の吹き出し（12x10px、黒い点 3 つ）を出す */
function drawPersuasionMarks(ctx: CanvasRenderingContext2D, reg: Registry, state: BattleState): void {
  for (const u of state.units) {
    if (u.side !== 'enemy' || u.persuasion === null || u.retired || u.hp <= 0) continue;
    const def = defOf(reg, u.defId);
    const p = bodyCenter(mapToLogical(u.pos), def, UNIT_R);
    const half = drawHalf(def, UNIT_R);
    // HPバー（幅 26）と「！」（中央）に重ならないよう、HPバーの右隣に置く
    // 画面の右端でクリップしないよう、吹き出し（幅 12）が収まる位置までに抑える
    const x = Math.min(Math.round(p.x + 15), LOGICAL_W - 12);
    const y = Math.round(p.y - half - 4 - 10);
    ctx.fillStyle = '#ffd479';
    ctx.fillRect(x, y, 12, 8);
    ctx.fillRect(x + 2, y + 8, 3, 2); // 吹き出しの尾
    ctx.fillStyle = '#000';
    for (const dx of [2, 5, 8]) ctx.fillRect(x + dx, y + 3, 2, 2);
  }
}

/** 気づかれた敵の頭上に「！」を出す。索敵範囲そのものは見せない */
function drawAlertMarks(ctx: CanvasRenderingContext2D, reg: Registry, state: BattleState): void {
  ctx.fillStyle = COLORS.alert;
  ctx.font = 'bold 22px sans-serif';
  ctx.textAlign = 'center';
  for (const m of alertMarks(state.units, state.time)) {
    const def = defOf(reg, m.defId);
    const p = bodyCenter(mapToLogical(m.pos), def, UNIT_R);
    const half = drawHalf(def, UNIT_R);
    ctx.fillText('！', p.x, p.y - half - 10);
  }
  ctx.textAlign = 'left';
}

function drawVictoryMarker(ctx: CanvasRenderingContext2D, stage: StageDef): void {
  // ゴールがあるのは reach だけ（survive・annihilate は上の帯に条件を出す。工程 1 の Task 7）
  if (stage.victory.type !== 'reach') return;
  const p = mapToLogical(stage.victory.pos);
  ctx.strokeStyle = COLORS.goal;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(p.x, p.y, stage.victory.radius, 0, Math.PI * 2);
  ctx.stroke();

  // 旗。ここがゴールだとひと目でわかるように
  ctx.fillStyle = COLORS.goal;
  ctx.fillRect(p.x - 2, p.y - 26, 4, 26);
  ctx.beginPath();
  ctx.moveTo(p.x + 2, p.y - 26);
  ctx.lineTo(p.x + 22, p.y - 19);
  ctx.lineTo(p.x + 2, p.y - 12);
  ctx.closePath();
  ctx.fill();
}

/** 飛んでいる矢と魔法。位置はシムが持っているので、ここは見た目だけ */
function drawProjectiles(ctx: CanvasRenderingContext2D, state: BattleState): void {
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

/** 護衛対象の頭上に印を出す。倒れたら即敗北するのがどれかを盤面で示す */
function drawEscortMarks(ctx: CanvasRenderingContext2D, state: BattleState, escorts: Set<string>): void {
  ctx.fillStyle = COLORS.escort;
  for (const u of state.units) {
    if (u.retired || u.side !== 'player' || !escorts.has(u.defId)) continue;
    const def = defOf(state.reg, u.defId);
    const p = bodyCenter(mapToLogical(u.pos), def, UNIT_R);
    const half = drawHalf(def, UNIT_R);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - half - 14);
    ctx.lineTo(p.x - 6, p.y - half - 24);
    ctx.lineTo(p.x + 6, p.y - half - 24);
    ctx.closePath();
    ctx.fill();
  }
}

function drawBonds(ctx: CanvasRenderingContext2D, state: BattleState): void {
  ctx.lineWidth = 3;
  ctx.strokeStyle = COLORS.bond;
  const units = playerUnits(state);
  const supportersList = units.map((u) => ({ id: u.defId, pos: u.pos, retired: u.retired, uid: u.uid }));
  for (const unit of units) {
    if (unit.engagedWith === null) continue;
    for (const s of bondSupporters(state.reg, unit.uid, unit.defId, unit.pos, supportersList)) {
      const other = units.find((u) => u.uid === s.uid);
      if (!other) continue;
      const a = bodyCenter(mapToLogical(unit.pos), defOf(state.reg, unit.defId), UNIT_R);
      const b = bodyCenter(mapToLogical(other.pos), defOf(state.reg, other.defId), UNIT_R);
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
  const def = defOf(reg, unit.defId);
  const foot = mapToLogical(displayPos(effects, unit.uid, unit.pos));
  const p = bodyCenter(foot, def, UNIT_R);
  const sheet = def.sprites.map;
  const frame = sheet === null ? STILL : frameFor(anim, unit.uid, sheet, time);
  drawMapUnit(ctx, p, UNIT_R, def, images, frame);
}

function drawUnits(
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
    const def = defOf(reg, unit.defId);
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

// 暗い膜用のオフスクリーン。マップの大きさで1枚を使い回す（毎フレーム作り直さない）
let veil: HTMLCanvasElement | null = null;
const lightCache = new WeakMap<StageDef, LightSource[]>();

/**
 * 暗いステージ（stage.darkness）の膜。マップの範囲だけを暗くし、明かりのまわりを放射状に抜く。
 * 明かりは輪の大きさと明るさだけが揺れる（絵は動かない）。揺れは戦闘の時計でなく実時間で、配置中も動く
 */
function drawLighting(ctx: CanvasRenderingContext2D, state: BattleState, nowMs: number): void {
  const { stage, grid } = state;
  if (stage.darkness === undefined) return;
  const w = grid.cols * grid.cell;
  const h = grid.rows * grid.cell;
  if (veil === null) veil = document.createElement('canvas');
  if (veil.width !== w || veil.height !== h) {
    veil.width = w;
    veil.height = h;
  }
  const vctx = veil.getContext('2d');
  if (vctx === null) return;
  let lights = lightCache.get(stage);
  if (lights === undefined) {
    lights = lightSources(stage);
    lightCache.set(stage, lights);
  }

  vctx.globalCompositeOperation = 'source-over';
  vctx.clearRect(0, 0, w, h);
  vctx.fillStyle = `rgba(6, 8, 24, ${stage.darkness})`;
  vctx.fillRect(0, 0, w, h);
  vctx.globalCompositeOperation = 'destination-out';
  const flickers = lights.map((l) => flicker(l.radius, nowMs, Math.floor(l.y / grid.cell) * grid.cols + Math.floor(l.x / grid.cell)));
  lights.forEach((l, i) => {
    const f = flickers[i]!;
    const g = vctx.createRadialGradient(l.x, l.y, 0, l.x, l.y, f.radius);
    g.addColorStop(0, `rgba(0, 0, 0, ${f.alpha})`);
    g.addColorStop(0.5, `rgba(0, 0, 0, ${f.alpha * 0.7})`);
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    vctx.fillStyle = g;
    vctx.fillRect(l.x - f.radius, l.y - f.radius, f.radius * 2, f.radius * 2);
  });

  const origin = mapToLogical({ x: 0, y: 0 });
  ctx.save();
  // 膜はマップの範囲だけ。上下のバーの領域にはかけない
  ctx.beginPath();
  ctx.rect(origin.x, origin.y, w, h);
  ctx.clip();
  ctx.drawImage(veil, origin.x, origin.y);
  // 明かりに暖色をうっすら足す
  ctx.globalCompositeOperation = 'lighter';
  lights.forEach((l, i) => {
    const f = flickers[i]!;
    const cx = origin.x + l.x;
    const cy = origin.y + l.y;
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, f.radius);
    g.addColorStop(0, `rgba(255, 170, 70, ${0.16 * f.alpha})`);
    g.addColorStop(1, 'rgba(255, 170, 70, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(cx - f.radius, cy - f.radius, f.radius * 2, f.radius * 2);
  });
  ctx.restore();
}

export function drawEffects(ctx: CanvasRenderingContext2D, effects: EffectState): void {
  for (const e of effects.items) {
    if ((e.wait ?? 0) > 0) continue;
    switch (e.kind) {
      case 'hit': {
        const p = atBody(e.pos);
        const ratio = Math.max(0, e.ttl / HIT_EFFECT_DURATION);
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
        ctx.fillStyle = e.critical ? '#ff8a3c' : '#ffffff';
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
      default: {
        const _exhaustive: never = e;
        void _exhaustive;
        break;
      }
    }
  }
}

/** 角の丸い札を描く。x は左端、y は 7、高さ 36 */
function fillPill(ctx: CanvasRenderingContext2D, x: number, w: number, fill: string, border: string): void {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(x, 7, w, 36, 18);
  ctx.fill();
  ctx.strokeStyle = border;
  ctx.lineWidth = 2;
  ctx.stroke();
}

/** 上の帯の右上の札（戦闘の始まりは勝ちの条件、戦闘中は残り）。right は右端の x */
function drawBarPill(ctx: CanvasRenderingContext2D, text: string, right: number, color: string, border: string): void {
  ctx.font = '20px sans-serif';
  const w = ctx.measureText(text).width + 28;
  fillPill(ctx, right - w, w, '#1d2c3a', border);
  ctx.fillStyle = color;
  ctx.fillText(text, right - w + 14, MAP_ORIGIN.y / 2);
}

function drawTopBar(ctx: CanvasRenderingContext2D, state: BattleState): void {
  ctx.fillStyle = COLORS.bar;
  ctx.fillRect(0, 0, LOGICAL_W, MAP_ORIGIN.y);
  ctx.fillStyle = COLORS.text;
  ctx.font = '20px sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(state.stage.name, 16, MAP_ORIGIN.y / 2);

  const cond = state.stage.victory;
  if (state.phase === 'placement') {
    // 戦闘の始まり: 勝ちの条件（戦闘中は「残り」に変わる）
    drawBarPill(ctx, victoryLabel(cond), LOGICAL_W - 14, COLORS.goal, COLORS.goal);
    return;
  }
  const progress = victoryProgress(state);
  if (progress !== null) drawBarPill(ctx, progress, LOGICAL_W - 14, COLORS.text, '#3a566e');
  if (cond.type === 'survive') {
    // 進みの線。残り時間の色は変えない（時間が迫るほど勝ちに近いので、危険な色にしない）
    ctx.fillStyle = '#2a3744';
    ctx.fillRect(0, MAP_ORIGIN.y - 4, LOGICAL_W, 4);
    ctx.fillStyle = COLORS.goal;
    ctx.fillRect(0, MAP_ORIGIN.y - 4, LOGICAL_W * Math.min(1, state.time / cond.seconds), 4);
  }
  if (state.phase === 'battle' && upcomingWarnings(state.stage, state.wavesSpawned, state.time).length > 0) {
    ctx.font = 'bold 20px sans-serif';
    const text = '増援が 来る！';
    const w = ctx.measureText(text).width + 28;
    fillPill(ctx, (LOGICAL_W - w) / 2, w, '#4a1c1c', COLORS.alert);
    ctx.fillStyle = '#ffb3b3';
    ctx.fillText(text, (LOGICAL_W - w) / 2 + 14, MAP_ORIGIN.y / 2);
  }
}

/** 増援の警告の印。出る場所に赤い輪と「！」と残り秒（波が出る WAVE_WARN_SECONDS 秒前から、出るまで） */
function drawWaveWarnings(ctx: CanvasRenderingContext2D, state: BattleState): void {
  if (state.phase !== 'battle') return;
  const pulse = 1 + 0.1 * Math.sin(nowMs() / 130);
  for (const w of upcomingWarnings(state.stage, state.wavesSpawned, state.time)) {
    const p = mapToLogical(w.pos);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(pulse, pulse);
    ctx.fillStyle = 'rgba(255, 90, 90, 0.18)';
    ctx.strokeStyle = COLORS.alert;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 26px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('！', 0, 1);
    ctx.restore();
    ctx.font = '18px sans-serif';
    ctx.textAlign = 'center';
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 3;
    const label = `${Math.ceil(w.secondsLeft)}秒`;
    ctx.strokeText(label, p.x, p.y - 38);
    ctx.fillStyle = '#ffb3b3';
    ctx.fillText(label, p.x, p.y - 38);
    ctx.textAlign = 'left';
  }
}

/** 出撃している全員ぶんの移動先を常に出す。誰がどこへ向かっているかを盤面だけで読めるようにする */
export function drawGoalMarkers(
  ctx: CanvasRenderingContext2D,
  reg: Registry,
  state: BattleState,
  selected: string | null,
): void {
  for (const unit of state.units) {
    if (unit.side !== 'player' || unit.retired || !unit.goalPos) continue;
    const a = mapToLogical(unit.pos);
    const g = mapToLogical(unit.goalPos);
    const color = defOf(reg, unit.defId).color;
    const isSelected = unit.uid === selected;

    ctx.strokeStyle = color;

    if (isSelected) {
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(g.x, g.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.lineWidth = isSelected ? 3 : 2;
    ctx.beginPath();
    ctx.arc(g.x, g.y, isSelected ? 11 : 6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(g.x, g.y, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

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
  const def = defOf(reg, defId);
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
    const sheet = defOf(reg, u.defId).sprites.map;
    if (sheet === null) continue;
    const frame = frameFor(anim, u.uid, sheet, state.time);
    const feet = mapToLogical(u.pos);
    ctx.fillText(`${stateOf(anim, u.uid, state.time)} ${frame.col}`, feet.x, feet.y + 12);
  }
  ctx.textAlign = 'left';
  ctx.fillText(label, 4, MAP_ORIGIN.y + 12);
  ctx.restore();
}
