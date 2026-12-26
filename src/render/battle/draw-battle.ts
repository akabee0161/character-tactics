import type { Registry } from '../../engine/registry';
import type { ImageCache } from '../images';
import type { AnimStore } from '../anim';
import type { EffectState } from '../effects';
import type { BattleState, Vec2 } from '../../core/types';
import { nowMs } from '../clock';
import { LOGICAL_H, LOGICAL_W } from '../viewport';
import { shakeOffset } from '../skill-fx';
import { COLORS } from './palette';
import { drawTerrain, drawLighting, drawStand } from './terrain';
import { drawBonds, drawUnit } from './units';
import { displayFoot } from '../effects';
import { drawOrder } from '../terrain/draw-order';
import { standImage, standsOf } from '../terrain/stand-art';
import type { Stand } from '../terrain/stand-art';
import type { StageDef } from '../../engine/schema/stage';
import { drawAlertMarks, drawEscortMarks, drawGoalMarkers, drawPersuasionMarks, drawVictoryMarker, drawVillagerMarks } from './marks';
import { drawItemMarks } from './item-marks';
import { drawMist } from './mist';
import { drawEffects, drawProjectiles } from './fx-draw';
import { drawTopBar, drawWaveWarnings } from './top-bar';
import { drawSpellCircle } from './spell-circle';

// 立っている物はステージの地図だけで決まるので、1 度だけ選ぶ
const standCache = new WeakMap<StageDef, Stand[]>();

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
  const dark = state.stage.darkness !== undefined;
  const drawGroundMarks = (): void => {
    drawSpellCircle(ctx, state);
    drawGoalMarkers(ctx, reg, state, selected);
    drawBonds(ctx, state);
  };
  if (!dark) drawGroundMarks();
  // 立っている物とユニットの体は、足もとが奥の物から描く
  let stands = standCache.get(state.stage);
  if (stands === undefined) {
    stands = standsOf(state.stage);
    standCache.set(state.stage, stands);
  }
  const map = { w: state.grid.cols * state.grid.cell, h: state.grid.rows * state.grid.cell };
  const units = state.units.map((unit) => ({ unit, footY: displayFoot(effects, unit.uid, unit.pos).y }));
  for (const d of drawOrder(stands, units)) {
    if (d.kind === 'stand') drawStand(ctx, d.stand, standImage(d.stand, state.visited), images, map);
    else drawUnit(ctx, reg, state, d.unit, selected, effects, images, anim, 'bodies');
  }
  // 暗いステージ: 地形・物・ユニットの体に膜をかけ、印・つなぐ線は膜の上に描く
  if (dark) {
    drawLighting(ctx, state, nowMs());
    drawGroundMarks();
  }
  // ゴールの輪と旗は、地図の上の端の木の葉に隠れないよう、物より後に描く
  drawVictoryMarker(ctx, state.stage);
  drawItemMarks(ctx, state);
  drawMist(ctx, state);
  // HPバー・旗・選択の輪は、必ず物より上
  for (const unit of state.units) drawUnit(ctx, reg, state, unit, selected, effects, images, anim, 'marks');
  drawAlertMarks(ctx, reg, state);
  drawPersuasionMarks(ctx, reg, state);
  drawVillagerMarks(ctx, reg, state, images);
  drawProjectiles(ctx, state);
  drawEscortMarks(ctx, state, escorts);
  drawEffects(ctx, effects);
  drawWaveWarnings(ctx, state);
  ctx.restore();
  drawTopBar(ctx, { reg, images }, state);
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
