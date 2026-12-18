import { drawBattle } from '../../render/draw';
import type { ImageCache } from '../../render/images';
import { drawStatCard } from '../../ui/card-view';
import { levelUpCard } from '../../ui/levelup';
import type { LevelUpEvent } from '../../ui/levelup';
import { drawBottomBar } from '../../ui/screens';
import type { App } from '../shared/app';
import type { BattleSession } from '../shared/session';

/** レベルアップの札。止まった戦闘の上に、先頭の 1 人の札を重ねる */
export function drawLevelUpScreen(
  app: App, s: BattleSession, ev: LevelUpEvent, ctx: CanvasRenderingContext2D, images: ImageCache,
): void {
  drawBattle(ctx, app.reg, s.battle, null, s.effects, s.escorts, images, s.anim);
  drawBottomBar(ctx, app.reg, s.battle, null, s.escorts, images);
  drawStatCard(ctx, app.reg, levelUpCard(app.reg, ev), images, '戦闘に 戻る');
}
