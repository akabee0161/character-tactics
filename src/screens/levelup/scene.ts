import { tickEffects } from '../../render/effects';
import { goTo } from '../shared/app';
import type { Scene } from '../shared/scene';
import { drawLevelUpScreen } from './view';

/**
 * レベルアップの札。戦闘を止めて、上がった仲間の札を 1 人ずつ出す。
 * どこを押しても札を 1 枚閉じる。全部閉じたら戦闘に戻る（加入の会話・終わりの会話は戦闘の次の更新で判定する）
 */
export const levelupScene: Scene = {
  update(app, realDt) {
    if (app.session) tickEffects(app.session.effects, realDt);
  },

  draw(app, ctx, images) {
    const s = app.session;
    const first = s?.levelUps[0];
    if (s && first) drawLevelUpScreen(app, s, first, ctx, images);
  },

  pointerDown(app) {
    const s = app.session;
    if (!s) return;
    s.levelUps.shift();
    if (s.levelUps.length === 0) goTo(app, 'battle');
  },
};
