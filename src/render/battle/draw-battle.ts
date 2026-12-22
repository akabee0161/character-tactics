import type { Registry } from '../../engine/registry';
import type { ImageCache } from '../images';
import type { AnimStore } from '../anim';
import type { EffectState } from '../effects';
import type { BattleState, Vec2 } from '../../core/types';
import { nowMs } from '../clock';
import { LOGICAL_H, LOGICAL_W } from '../viewport';
import { shakeOffset } from '../skill-fx';
import { COLORS } from './palette';
import { drawTerrain, drawVisitedVillages, drawLighting } from './terrain';
import { drawBonds, drawUnits } from './units';
import { drawAlertMarks, drawEscortMarks, drawGoalMarkers, drawPersuasionMarks, drawVictoryMarker } from './marks';
import { drawEffects, drawProjectiles } from './fx-draw';
import { drawTopBar, drawWaveWarnings } from './top-bar';
import { drawSpellCircle } from './spell-circle';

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
    drawSpellCircle(ctx, state);
    drawVictoryMarker(ctx, state.stage);
    drawGoalMarkers(ctx, reg, state, selected);
    drawBonds(ctx, state);
    drawUnits(ctx, reg, state, selected, effects, images, anim, 'all');
  } else {
    // 暗いステージ: 地形とユニットの体に膜をかけ、印・つなぐ線・HPバー・選択の輪は膜の上に描く
    drawUnits(ctx, reg, state, selected, effects, images, anim, 'bodies');
    drawLighting(ctx, state, nowMs());
    drawSpellCircle(ctx, state);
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
