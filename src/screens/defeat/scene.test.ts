import { describe, expect, it } from 'vitest';
import { RETRY_BTN, TO_SELECT_BTN } from './layout';
import { testRegistry } from '../../core/testing';
import { newSave } from '../../save/save';
import type { SaveData } from '../../save/save';
import { goTo } from '../shared/app';
import { beginStage } from '../shared/session';
import { inside, makeTestApp, tap } from '../shared/test-app';

function defeatApp(index = 0, over: Partial<SaveData> = {}) {
  const app = makeTestApp({ save: { ...newSave(testRegistry()), ...over } });
  beginStage(app, index, false);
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

describe('20 で、ザルバ用のアイテムが足りずに負けたとき', () => {
  const short = { truthSeen: true, items: ['pendant', 'book', 'flag', 'bell'] as SaveData['items'] };
  const readAll = (app: ReturnType<typeof defeatApp>) => {
    for (let i = 0; i < 40 && app.scene === 'storyTalk'; i++) tap(app, { x: 270, y: 800 });
  };

  it('ステージ選択へ戻る前に、足りない物の手がかりだけが毎回出る', () => {
    const app = defeatApp(19, short);
    for (let n = 0; n < 2; n++) {
      goTo(app, 'defeat');
      tap(app, inside(TO_SELECT_BTN));
      expect(app.scene).toBe('storyTalk');
      const text = app.storyTalk!.talk.lines.map((l) => l.text).join();
      expect(text).toContain('『霧の川』');
      expect(text).toContain('『魔法使いの野営地』');
      expect(text).not.toContain('『まよいの森』');
      readAll(app);
      expect(app.scene).toBe('select');
    }
  });

  it('「もう一度」は、まだ読んでいない手がかりを 1 度だけはさんで、前の出撃で始め直す', () => {
    const app = defeatApp(19, short);
    tap(app, inside(RETRY_BTN));
    expect(app.scene).toBe('storyTalk');
    readAll(app);
    expect(app.scene).toBe('talk');
    const players = app.session!.battle.units.filter((u) => u.side === 'player');
    expect(players.map((u) => u.defId)).toEqual(app.retryStart!.sortie);
    goTo(app, 'defeat');
    tap(app, inside(RETRY_BTN));
    expect(app.scene).toBe('talk');
  });

  it('そろっているときと、ほかのステージでは出ない', () => {
    const all = { ...short, items: [...short.items, 'water', 'stone'] as SaveData['items'] };
    for (const [index, over] of [[19, all], [18, short]] as const) {
      const app = defeatApp(index, over);
      tap(app, inside(TO_SELECT_BTN));
      expect(app.scene).toBe('select');
    }
  });
});
