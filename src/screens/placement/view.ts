import { canChooseSortie, sortieCandidates } from '../../core/sortie';
import type { BattleState } from '../../core/types';
import type { ImageCache } from '../../render/images';
import { drawBattle } from '../../render/battle/draw-battle';
import { victoryLabel } from '../../render/objective-text';
import { LOGICAL_W, mapToLogical } from '../../render/viewport';
import { BOTTOM_PANEL_Y, MESSAGE_BAR } from '../shared/layout';
import { CONDITION_CARD_H, CONDITION_CARD_W, CONDITION_CARD_X, SORTIE_BTN, START_BTN, conditionCardY } from './layout';
import { drawBottomBar } from '../shared/hud';
import { INK, button } from '../shared/widgets';
import type { App } from '../shared/app';
import { drawMapDragPreview } from '../shared/map-pointer';
import { drawOverlay } from '../shared/overlay-layer';
import type { BattleSession } from '../shared/session';

/** 配置の画面。止まったマップ・下の帯・置ける範囲と勝ちの条件・ボタン・重ねた物・ドラッグの予告の順に描く */
export function drawPlacementScreen(app: App, s: BattleSession, ctx: CanvasRenderingContext2D, images: ImageCache): void {
  const battle = s.battle;
  drawBattle(ctx, app.reg, battle, s.selected, s.effects, s.escorts, images, s.anim);
  drawBottomBar(ctx, app.reg, battle, s.selected, s.escorts, images);
  drawPlacement(ctx, battle, canChooseSortie(battle.stage, sortieCandidates(app.reg, battle.stage, app.save.members)));
  drawOverlay(app, ctx, images);
  drawMapDragPreview(app, s, ctx, images);
}

/** 配置の場面。canChoose（出撃を選べる）のとき、上段は左「出撃を 選ぶ」・右「始める」に分かれる */
function drawPlacement(ctx: CanvasRenderingContext2D, state: BattleState, canChoose: boolean): void {
  ctx.fillStyle = 'rgba(16, 24, 32, 0.35)';
  ctx.fillRect(0, 0, LOGICAL_W, BOTTOM_PANEL_Y);

  // 置ける範囲を見せる。境界の線より下が置ける側
  const edgeY = mapToLogical({ x: 0, y: state.stage.placement.minY }).y;
  ctx.fillStyle = 'rgba(255, 212, 121, 0.12)';
  ctx.fillRect(0, edgeY, LOGICAL_W, BOTTOM_PANEL_Y - edgeY);
  ctx.strokeStyle = '#ffd479';
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 6]);
  ctx.beginPath();
  ctx.moveTo(0, edgeY);
  ctx.lineTo(LOGICAL_W, edgeY);
  ctx.stroke();
  ctx.setLineDash([]);

  // 勝ちの条件の札（見本で依頼者と合わせた形）。着くは、マップにゴールの旗が見えるので出さない
  if (state.stage.victory.type !== 'reach') {
    const foes = state.units.filter((u) => u.side === 'enemy' && !u.retired && u.hp > 0).map((u) => mapToLogical(u.pos));
    const cy = conditionCardY(foes, edgeY);
    ctx.fillStyle = 'rgba(16, 24, 32, 0.92)';
    ctx.beginPath();
    ctx.roundRect(CONDITION_CARD_X, cy, CONDITION_CARD_W, CONDITION_CARD_H, 10);
    ctx.fill();
    ctx.strokeStyle = '#ffd479';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#9fb3c4';
    ctx.font = '16px sans-serif';
    ctx.fillText('この 戦いで 勝つには', LOGICAL_W / 2, cy + 20);
    ctx.fillStyle = INK;
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText(victoryLabel(state.stage.victory), LOGICAL_W / 2, cy + 52);
    ctx.textAlign = 'left';
  }

  if (canChoose) {
    button(ctx, SORTIE_BTN, '出撃を 選ぶ', true, false);
    button(ctx, START_BTN, '始める', true, true);
  } else {
    button(ctx, MESSAGE_BAR, '始める', true, true);
  }
}
