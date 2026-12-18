import { describe, expect, it } from 'vitest';
import { RETRY_BTN, TO_SELECT_BTN } from './layout';
import { goTo } from '../shared/app';
import { beginStage } from '../shared/session';
import { inside, makeTestApp, tap } from '../shared/test-app';

function defeatApp() {
  const app = makeTestApp();
  beginStage(app, 0, false);
  const players = app.session!.battle.units.filter((u) => u.side === 'player');
  // 挑み直しの記録は、前に「始める」を押したときの出撃と置き場所。ここでは 1 人目を 1 マスずらして覚えさせる
  const moved = players.map((u, i) => [u.defId, i === 0 ? { x: u.pos.x + 32, y: u.pos.y } : { ...u.pos }] as const);
  app.retryStart = { stageId: app.session!.stageId, sortie: players.map((u) => u.defId), positions: new Map(moved) };
  goTo(app, 'defeat');
  return app;
}

describe('負け', () => {
  it('「もう一度」は、覚えた出撃と置き場所で同じステージを始め直す', () => {
    const app = defeatApp();
    const before = app.session;
    tap(app, inside(RETRY_BTN));
    expect(app.session).not.toBe(before);
    const players = app.session!.battle.units.filter((u) => u.side === 'player');
    expect(players.map((u) => u.defId)).toEqual(app.retryStart!.sortie);
    for (const u of players) expect(u.pos).toEqual(app.retryStart!.positions.get(u.defId));
  });

  it('「ステージを 選ぶ」でステージ選択へ', () => {
    const app = defeatApp();
    tap(app, inside(TO_SELECT_BTN));
    expect(app.scene).toBe('select');
  });
});
