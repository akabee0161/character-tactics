import { describe, expect, it } from 'vitest';
import type { ClearRecord, XpGain } from '../../save/progression';
import { resultSlot, NEXT_BTN } from './layout';
import { goTo } from '../shared/app';
import { CARD_CLOSE_BTN } from '../shared/layout';
import { beginStage } from '../shared/session';
import { newSave } from '../../save/save';
import type { SaveData } from '../../save/save';
import { inside, makeTestApp, tap, testRegistry } from '../shared/test-app';

const CLEAR: ClearRecord = {
  seconds: 60, best: 60, prevBest: null, isRecord: true,
  fallen: 0, bestFallen: null, prevBestFallen: null, isFallenRecord: false,
};

function resultApp(gains: XpGain[]) {
  const app = makeTestApp();
  beginStage(app, 0, false);
  app.result = { gains, clear: CLEAR };
  goTo(app, 'result');
  return app;
}

const LEVELED: XpGain = {
  id: 'roran', before: { level: 1, xp: 0 }, after: { level: 2, xp: 0 }, leveledUp: true, joined: false,
};

describe('結果', () => {
  it('「次へ」でステージ選択の一番上へ戻る', () => {
    const app = resultApp([]);
    app.select.scrollY = 120;
    tap(app, inside(NEXT_BTN));
    expect(app.scene).toBe('select');
    expect(app.select.scrollY).toBe(0);
    expect(app.overlay).toBeNull();
  });

  it('レベルが上がった行を押すと札が開き、開いている間は「次へ」の位置を押しても次へ進まず、× で閉じる', () => {
    const app = resultApp([LEVELED]);
    tap(app, inside(resultSlot(0)));
    expect(app.overlay?.kind).toBe('card');
    tap(app, inside(NEXT_BTN));
    expect([app.overlay?.kind, app.scene]).toEqual(['card', 'result']);
    tap(app, inside(CARD_CLOSE_BTN));
    expect(app.overlay).toBeNull();
    expect(app.scene).toBe('result');
  });

  it('レベルが上がっていない行を押しても札は開かない', () => {
    const app = resultApp([{ ...LEVELED, leveledUp: false }]);
    tap(app, inside(resultSlot(0)));
    expect(app.overlay).toBeNull();
  });
});

describe('アイテムが足りずに 10 に勝った後', () => {
  const after = (index: number, over: Partial<SaveData>) => {
    const app = makeTestApp({ save: { ...newSave(testRegistry()), ...over } });
    beginStage(app, index, false);
    app.result = { gains: [], clear: CLEAR };
    goTo(app, 'result');
    app.select.scrollY = 120;
    tap(app, inside(NEXT_BTN));
    return app;
  };

  it('足りない分の手がかりが出てから、選択の一番上へ戻る', () => {
    const app = after(9, { clearedStageIds: ['stage10'], items: ['book'] });
    expect(app.scene).toBe('storyTalk');
    expect(app.storyTalk!.talk.lines).toHaveLength(2);
    for (let i = 0; i < 40 && app.scene === 'storyTalk'; i++) tap(app, { x: 270, y: 800 });
    expect([app.scene, app.select.scrollY]).toEqual(['select', 0]);
  });

  it('不足の結末の後、アイテムのあるステージに勝って 3 つそろうと、10 へもう一度行く話が出る', () => {
    const all = ['pendant', 'book', 'flag'] as SaveData['items'];
    const app = after(7, { clearedStageIds: ['stage8', 'stage10'], items: all });
    expect(app.scene).toBe('storyTalk');
    expect(app.storyTalk!.talk.lines.map((l) => l.text).join()).toContain('『ガルムの最後』');
    // アイテムの無いステージと、10 より前では出ない
    expect(after(4, { clearedStageIds: ['stage5', 'stage10'], items: all }).scene).toBe('select');
    expect(after(7, { clearedStageIds: ['stage8'], items: all }).scene).toBe('select');
  });

  it('真相を見た後と、ほかのステージでは、すぐ選択へ', () => {
    expect(after(9, { clearedStageIds: ['stage10'], truthSeen: true, items: ['pendant', 'book', 'flag'] }).scene).toBe('select');
    expect(after(3, { clearedStageIds: ['stage4', 'stage10'] }).scene).toBe('select');
  });
});
