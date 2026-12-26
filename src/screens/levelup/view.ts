import { drawBattle } from '../../render/battle/draw-battle';
import type { ImageCache } from '../../render/images';
import { drawStatCard } from '../shared/card-view';
import { LEVELUP_NEXT_BTN } from '../shared/layout';
import { levelUpCard } from '../shared/levelup';
import type { LevelUpEvent } from '../shared/levelup';
import { drawBottomBar } from '../shared/hud';
import type { App } from '../shared/app';
import type { BattleSession } from '../shared/session';

/** レベルアップの札。止まった戦闘の上に、先頭の 1 人の札を重ねる */
export function drawLevelUpScreen(
  app: App, s: BattleSession, ev: LevelUpEvent, ctx: CanvasRenderingContext2D, images: ImageCache,
): void {
  drawBattle(ctx, app.reg, s.battle, null, s.effects, s.escorts, images, s.anim);
  drawBottomBar(ctx, app.reg, s.battle, null, s.escorts, images);
  drawStatCard(ctx, app.reg, levelUpCard(app.reg, ev), images, LEVELUP_NEXT_BTN);
}
