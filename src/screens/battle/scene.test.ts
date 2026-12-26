import { describe, expect, it } from 'vitest';
import { pickStageOutro, visitKey } from '../../core/dialogue';
import { CELL_PX } from '../../engine/schema/base';
import { itemsOnField } from '../../core/events';
import { talkContextOf } from '../../save/progression';
import { inside, makeTestApp, placementApp, pointer, startButton, tap } from '../shared/test-app';
import { mapToLogical } from '../../render/viewport';
import { unitBody } from '../shared/map-pointer';
import { goTo } from '../shared/app';
import type { App } from '../shared/app';
import { SCENES } from '../shared/scenes';
import { beginStage } from '../shared/session';
import { startEventTalk } from '../talk/scene';

function battleApp(index = 0): App {
  const app = placementApp(index);
  tap(app, inside(startButton(app)));
  expect(app.scene).toBe('battle');
  return app;
}

function update(app: App, dt: number): void {
  SCENES[app.scene].update?.(app, dt);
}

describe('戦闘', () => {
  it('勝った更新の後は、終わりの会話があれば会話へ、無ければ結果へ', () => {
    const app = battleApp();
    app.session!.battle.phase = 'victory';
    update(app, 0);
    const hasOutro = pickStageOutro(app.reg, app.session!.battle.stage, talkContextOf(app.reg, app.save)).length > 0;
    expect(app.scene).toBe(hasOutro ? 'outro' : 'result');
  });

  it('終わりの会話が空のステージは、勝ったらすぐ結果へ', () => {
    const app = battleApp();
    const s = app.session!;
    s.battle.stage = { ...s.battle.stage, outro: [] };
    s.battle.phase = 'victory';
    update(app, 0);
    expect(app.scene).toBe('result');
    expect(app.save.clearedStageIds).toContain(s.stageId);
  });

  it('負けた更新の後は負けの画面へ', () => {
    const app = battleApp();
    app.session!.battle.phase = 'defeat';
    update(app, 0);
    expect(app.scene).toBe('defeat');
  });

  it('勝ち・負けで戦闘を終えると、進んでいたマップの操作を次の画面へ持ち越さない', () => {
    for (const phase of ['victory', 'defeat'] as const) {
      const app = battleApp();
      const s = app.session!;
      const u = s.battle.units.find((x) => x.side === 'player')!;
      const from = mapToLogical(unitBody(app.reg, u));
      pointer(app, 'down', from);
      pointer(app, 'move', { x: from.x + 30, y: from.y });
      expect(s.pointerStart).not.toBeNull();
      s.battle.phase = phase;
      update(app, 0);
      expect(s.pointerStart).toBeNull();
      expect(s.dragMap).toBeNull();
    }
  });

  it('レベルアップの札は 1 回押すごとに 1 枚閉じ、全部閉じたら戦闘へ戻る', () => {
    const app = battleApp();
    app.session!.levelUps = [{ type: 'levelUp' } as never, { type: 'levelUp' } as never];
    goTo(app, 'levelup');
    tap(app, { x: 10, y: 10 });
    expect(app.scene).toBe('levelup');
    tap(app, { x: 10, y: 10 });
    expect(app.scene).toBe('battle');
  });

  it('時間が進むと戦いも進む', () => {
    const app = battleApp();
    update(app, 0.1);
    expect(app.session!.battle.time).toBeGreaterThan(0);
  });
});

describe('アイテムを拾う', () => {
  const stage4 = () => {
    const app = battleApp(3);
    const s = app.session!;
    const item = s.battle.stage.items[0]!;
    s.battle.units.find((u) => u.side === 'player')!.pos = { x: item.col * 32 + 16, y: item.row * 32 + 16 };
    update(app, 1 / 60);
    return app;
  };

  it('会話が出て、読み終えると戦闘に戻る。勝つまでセーブには入らない', () => {
    const app = stage4();
    expect(app.scene).toBe('event');
    expect(app.session!.talk!.lines.map((l) => l.text).join()).toContain('ペンダント');
    for (let i = 0; i < 40 && app.scene === 'event'; i++) tap(app, { x: 270, y: 800 });
    expect(app.scene).toBe('battle');
    expect(app.session!.battle.itemsFound).toEqual(['pendant']);
    expect(app.save.items).toEqual([]);
  });

  it('拾った後に同じ戦いで村へ行くと、まだ拾っていない前提の話は出ない', () => {
    const app = stage4();
    for (let i = 0; i < 40 && app.scene === 'event'; i++) tap(app, { x: 270, y: 800 });
    const s = app.session!;
    const v = s.battle.stage.villages[0]!;
    const hints = v.talk.filter((l) => l.when?.notItem?.includes('pendant')).map((l) => l.text);
    expect(hints.length).toBeGreaterThan(0);
    s.battle.units = s.battle.units.filter((u) => u.side === 'player');
    s.battle.units[0]!.pos = { x: (v.col + 0.5) * CELL_PX, y: (v.row + 1.4) * CELL_PX };
    update(app, 1 / 30);
    expect(app.scene).toBe('event');
    const shown = s.talk!.lines.map((l) => l.text);
    for (const h of hints) expect(shown).not.toContain(h);
  });

  it('村・アイテム・ゴールに同じ瞬間に着いても、拾ってから勝つ', () => {
    const app = battleApp(3);
    const s = app.session!;
    const { stage } = s.battle;
    const v = stage.villages[0]!;
    const item = stage.items[0]!;
    if (stage.victory.type !== 'reach') throw new Error('ステージ 4 はゴールに着けば勝ち');
    s.battle.units = s.battle.units.filter((u) => u.side === 'player');
    s.battle.units[0]!.pos = { x: (v.col + 0.5) * CELL_PX, y: (v.row + 1.4) * CELL_PX };
    s.battle.units[1]!.pos = { x: (item.col + 0.5) * CELL_PX, y: (item.row + 0.5) * CELL_PX };
    s.battle.units[2]!.pos = { ...stage.victory.pos };
    const scene = (): string => app.scene;
    for (let i = 0; i < 300 && scene() !== 'result'; i++) {
      update(app, 1 / 30);
      if (scene() === 'event' || scene() === 'outro') tap(app, { x: 270, y: 800 });
    }
    expect(app.scene).toBe('result');
    expect(app.save.items).toEqual(['pendant']);
  });

  it('負けたら残らず、挑み直すとまた光っている', () => {
    const app = stage4();
    app.session!.battle.phase = 'defeat';
    goTo(app, 'battle');
    update(app, 0);
    expect(app.scene).toBe('defeat');
    expect(app.save.items).toEqual([]);
    beginStage(app, 3, true);
    expect(app.session!.battle.itemsFound).toEqual([]);
    expect(itemsOnField(app.session!.battle)).toHaveLength(1);
  });
});

describe('?debug の一時停止', () => {
  it('戦闘では止まり、コマ送りで 1 歩だけ進む', () => {
    const app = battleApp();
    app.services.debug = true;
    app.services.debugClock.paused = true;
    update(app, 0.1);
    expect(app.session!.battle.time).toBe(0);
    app.services.debugClock.stepQueued = true;
    update(app, 0.1);
    expect(app.session!.battle.time).toBeCloseTo(1 / 60);
  });

  it('会話の画面は止めない（文字送りが進む）', () => {
    const app = makeTestApp();
    app.services.debug = true;
    app.services.debugClock.paused = true;
    beginStage(app, 0, false);
    expect(app.scene).toBe('talk');
    update(app, 0.5);
    expect(app.session!.talk!.shown).toBeGreaterThan(0);

    startEventTalk(app, [{ speaker: null, text: 'あいうえお' }], false);
    expect(app.scene).toBe('event');
    update(app, 0.5);
    expect(app.session!.talk!.shown).toBeGreaterThan(0);
  });
});

describe('戦いの途中の村', () => {
  it('戦いの途中で村の会話を読んでも、その仲間の visitKey が既読になる。加入の村も同じ', () => {
    for (const [index, village] of [[0, 'v1'], [2, 'v1']] as const) {
      const app = placementApp(index);
      tap(app, inside(startButton(app)));
      expect(app.scene).toBe('battle');
      const s = app.session!;
      const stage = s.battle.stage;
      const v = stage.villages.find((x) => x.id === village)!;
      const gau = s.battle.units.find((u) => u.defId === 'gau')!;
      s.battle.units = s.battle.units.filter((u) => u.side === 'player');
      gau.pos = { x: (v.col + 0.5) * CELL_PX, y: (v.row + 1.4) * CELL_PX };
      const key = visitKey(stage, village, 'gau', talkContextOf(app.reg, app.save));
      SCENES.battle.update?.(app, 1 / 30);
      expect(app.scene, stage.id).toBe('event');
      expect(app.save.readTalks).not.toContain(key);
      for (let i = 0; i < 60 && app.scene === 'event'; i++) tap(app, { x: 270, y: 800 });
      expect(app.save.readTalks, stage.id).toContain(key);
    }
  });
});
