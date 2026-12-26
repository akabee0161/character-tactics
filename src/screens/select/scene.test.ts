import { describe, expect, it } from 'vitest';
import { TAP_SLOP } from '../shared/input';
import { SOUND_BTN, ROSTER_VIEW, STAGE_LIST_VIEW, itemSlot, visitBtnIn, rosterScrollMax, rosterSlot, stageListContentH, stageSlot } from './layout';
import { maxScroll } from '../shared/scroll';
import { visitVillageSlot } from '../shared/layout';
import { openOverlay } from '../shared/overlay-layer';
import { inside, makeTestApp, pointer, tap } from '../shared/test-app';
import { partyIds } from '../../core/party';
import { newSave } from '../../save/save';
import type { SaveData } from '../../save/save';
import { testRegistry } from '../shared/test-app';
import { enterSelect } from './scene';
import { allyCardFromSave } from '../shared/stat-card';

function selectApp() {
  const app = makeTestApp();
  enterSelect(app);
  return app;
}

/** ステージ 1 の枠の左上寄り（敵の顔の外） */
const STAGE1 = inside(stageSlot(0), 20, 20);

describe('ステージ選択', () => {
  it('ステージの枠で押して離すと、そのステージが始まる（ステージ 1 は開始の会話から）', () => {
    const app = selectApp();
    tap(app, STAGE1);
    expect(app.scene).toBe('talk');
    expect(app.session?.stageId).toBe('stage1');
  });

  it('一覧で指を動かして離すと、送るだけでステージは始まらない', () => {
    const app = selectApp();
    expect(maxScroll(stageListContentH(app.reg.stages.length), STAGE_LIST_VIEW.h)).toBeGreaterThan(0);
    const from = inside(STAGE_LIST_VIEW, 100, 300);
    const to = { x: from.x, y: from.y - (TAP_SLOP + 1) };
    pointer(app, 'down', from);
    pointer(app, 'move', to);
    pointer(app, 'up', to);
    expect(app.scene).toBe('select');
    expect(app.session).toBeNull();
    expect(app.select.scrollY).toBe(TAP_SLOP + 1);
  });

  it('真相の前は、一番下まで送っても 10 の枠で止まる', () => {
    const app = selectApp();
    for (let i = 0; i < 5; i++) {
      pointer(app, 'down', inside(STAGE_LIST_VIEW, 100, 450));
      pointer(app, 'move', inside(STAGE_LIST_VIEW, 100, 10));
      pointer(app, 'up', inside(STAGE_LIST_VIEW, 100, 10));
    }
    expect(app.select.scrollY).toBe(maxScroll(stageListContentH(10), STAGE_LIST_VIEW.h));
  });

  it('仲間の枠で札が開き、開いている間は一覧を押してもステージは始まらない', () => {
    const app = selectApp();
    tap(app, inside(rosterSlot(0, 0)));
    expect(app.overlay?.kind).toBe('card');
    tap(app, STAGE1);
    expect(app.scene).toBe('select');
    expect(app.session).toBeNull();
  });

  it('一覧を送っている途中に重ねる物を開くと、送りは終わる', () => {
    const app = selectApp();
    pointer(app, 'down', STAGE1);
    expect(app.select.drag).not.toBeNull();
    openOverlay(app, { kind: 'card', card: { name: 'x' } as never, back: null });
    expect(app.select.drag).toBeNull();
  });

  it('1 本目の指で送っている間に 2 本目で押しても、送りは続き、2 本目は何も始めない', () => {
    const app = selectApp();
    const from = inside(STAGE_LIST_VIEW, 100, 300);
    pointer(app, 'down', from, 1);
    pointer(app, 'down', inside(rosterSlot(0, 0)), 2);
    expect(app.overlay).toBeNull();
    pointer(app, 'down', STAGE1, 2);
    pointer(app, 'up', STAGE1, 2);
    expect(app.session).toBeNull();
    expect(app.select.drag?.pointerId).toBe(1);
    pointer(app, 'move', { x: from.x, y: from.y - 30 }, 1);
    expect(app.select.scrollY).toBe(30);
  });

  it('指が取り消されたら送りを終える', () => {
    const app = selectApp();
    pointer(app, 'down', STAGE1);
    pointer(app, 'cancel', STAGE1);
    expect(app.select.drag).toBeNull();
  });
});

describe('仲間の一覧の縦送り（18 人）', () => {
  const app18 = () => {
    const app = makeTestApp({ allies: 18 });
    enterSelect(app);
    return app;
  };
  const SLIDE = TAP_SLOP + 1;
  /** 仲間の一覧の上で、dy だけ縦に動かして離す（上へ動かすと一覧は下へ送られる） */
  const slide = (app: ReturnType<typeof app18>, from: { x: number; y: number }, dy: number) => {
    const to = { x: from.x, y: from.y + dy };
    pointer(app, 'down', from);
    pointer(app, 'move', to);
    pointer(app, 'up', to);
  };

  it('仲間は 18 人並び、送れる量は 0 より大きい', () => {
    const app = app18();
    expect(partyIds(app.reg, app.save.members)).toHaveLength(18);
    expect(rosterScrollMax(18)).toBeGreaterThan(0);
    expect(app.select.rosterScroll).toBe(0);
  });

  it('一覧を TAP_SLOP + 1 以上動かして離すと、札は開かず、送りの量が変わる', () => {
    const app = app18();
    slide(app, inside(ROSTER_VIEW, 100, 100), -SLIDE);
    expect(app.overlay).toBeNull();
    expect(app.select.rosterScroll).toBe(SLIDE);
    expect(app.select.scrollY).toBe(0);
  });

  it('送れる量より先へは送れず、上へも戻りすぎない', () => {
    const app = app18();
    slide(app, inside(ROSTER_VIEW, 100, 200), -200);
    expect(app.select.rosterScroll).toBe(rosterScrollMax(18));
    slide(app, inside(ROSTER_VIEW, 100, 10), 200);
    expect(app.select.rosterScroll).toBe(0);
  });

  it('送った後に 16 人目の枠の位置で押して離すと、16 人目の札が開く', () => {
    const app = app18();
    const max = rosterScrollMax(18);
    slide(app, inside(ROSTER_VIEW, 100, 200), -200);
    expect(app.select.rosterScroll).toBe(max);
    tap(app, inside(rosterSlot(15, max)));
    expect(app.overlay?.kind).toBe('card');
    const id = partyIds(app.reg, app.save.members)[15]!;
    expect(app.overlay?.kind === 'card' && app.overlay.card.name).toBe(app.reg.units.get(id)!.name);
  });

  it('送っていない状態では、見える範囲の外にある 16 人目の枠の位置を押しても札は開かない', () => {
    const app = app18();
    tap(app, inside(rosterSlot(15, 0)));
    expect(app.overlay).toBeNull();
  });

  it('ほとんど動かさずに離したときは送りが変わらず札が開く（動きが TAP_SLOP 以内）', () => {
    const app = app18();
    const from = inside(rosterSlot(0, 0));
    slide(app, from, -TAP_SLOP);
    expect(app.overlay?.kind).toBe('card');
  });

  it('仲間の一覧を送っている間に、2 本目の指でステージを押しても何も始まらない', () => {
    const app = app18();
    const from = inside(ROSTER_VIEW, 100, 100);
    pointer(app, 'down', from, 1);
    pointer(app, 'down', STAGE1, 2);
    pointer(app, 'up', STAGE1, 2);
    expect(app.session).toBeNull();
    pointer(app, 'move', { x: from.x, y: from.y - 30 }, 1);
    expect(app.select.rosterScroll).toBe(30);
  });

  it('入り直すと仲間の一覧も一番上へ戻る', () => {
    const app = app18();
    slide(app, inside(ROSTER_VIEW, 100, 200), -200);
    enterSelect(app);
    expect(app.select.rosterScroll).toBe(0);
  });
});

describe('一覧の見える範囲の外では離しても何も起きない', () => {
  const app18 = () => {
    const app = makeTestApp({ allies: 18 });
    enterSelect(app);
    return app;
  };

  it('仲間の一覧: 範囲の中で押して、下の外（見えていない 17 人目の枠の上）で離しても、札は開かない', () => {
    const app = app18();
    const x = 270;
    pointer(app, 'down', { x, y: ROSTER_VIEW.y + ROSTER_VIEW.h - 2 });
    pointer(app, 'up', { x, y: ROSTER_VIEW.y + ROSTER_VIEW.h + 6 });
    expect(rosterSlot(16, 0).y).toBeGreaterThanOrEqual(ROSTER_VIEW.y + ROSTER_VIEW.h);
    expect(app.overlay).toBeNull();
  });

  it('仲間の一覧: 送り終えた後、範囲の中で押して、上の外（送り出された 1 人目の枠の上）で離しても、札は開かない', () => {
    const app = app18();
    pointer(app, 'down', inside(ROSTER_VIEW, 100, 200));
    pointer(app, 'move', inside(ROSTER_VIEW, 100, 0));
    pointer(app, 'up', inside(ROSTER_VIEW, 100, 0));
    expect(app.select.rosterScroll).toBe(rosterScrollMax(18));
    const hidden = rosterSlot(0, app.select.rosterScroll);
    expect(hidden.y + hidden.h).toBeLessThanOrEqual(ROSTER_VIEW.y);
    pointer(app, 'down', { x: 100, y: ROSTER_VIEW.y + 2 });
    pointer(app, 'up', { x: 100, y: ROSTER_VIEW.y - 5 });
    expect(app.overlay).toBeNull();
  });

  it('仲間の一覧: 横に大きく動かして隣の枠の上で離しても、札は開かない', () => {
    const app = app18();
    const a = inside(rosterSlot(0, 0));
    const b = inside(rosterSlot(1, 0));
    pointer(app, 'down', a);
    pointer(app, 'move', b);
    pointer(app, 'up', b);
    expect(app.overlay).toBeNull();
  });

  it('ステージの一覧: 範囲の中で押して、外で離しても、ステージは始まらない', () => {
    const save = { ...newSave(testRegistry()), clearedStageIds: testRegistry().stages.map((s) => s.id) };
    const app = makeTestApp({ save });
    enterSelect(app);
    const x = stageSlot(6).x + 20;
    pointer(app, 'down', { x, y: STAGE_LIST_VIEW.y + STAGE_LIST_VIEW.h - 2 });
    pointer(app, 'up', { x, y: STAGE_LIST_VIEW.y + STAGE_LIST_VIEW.h + 6 });
    expect(app.scene).toBe('select');
    expect(app.session).toBeNull();
  });
});

describe('一度 TAP_SLOP を超えて動かしたら、開始点へ戻って離してもタップにしない', () => {
  it('仲間の一覧: 送ってから開始点へ戻して離しても、札は開かない', () => {
    const app = makeTestApp({ allies: 18 });
    enterSelect(app);
    const from = inside(ROSTER_VIEW, 100, 200);
    pointer(app, 'down', from);
    pointer(app, 'move', { x: from.x, y: from.y - 40 });
    pointer(app, 'move', from);
    pointer(app, 'up', from);
    expect(app.overlay).toBeNull();
  });

  it('ステージの一覧: 送ってから開始点へ戻して離しても、ステージは始まらない', () => {
    const app = makeTestApp();
    enterSelect(app);
    const from = STAGE1;
    pointer(app, 'down', from);
    pointer(app, 'move', { x: from.x, y: from.y - 40 });
    pointer(app, 'move', from);
    pointer(app, 'up', from);
    expect(app.scene).toBe('select');
    expect(app.session).toBeNull();
  });
});

describe('ステージ選択の音のボタン', () => {
  it('音のボタンで切り替わり、画面は替わらない', () => {
    const app = selectApp();
    tap(app, inside(SOUND_BTN));
    expect([app.scene, app.soundOn]).toEqual(['select', false]);
  });

  it('カードなどを重ねている間は押せない', () => {
    const app = selectApp();
    openOverlay(app, { kind: 'card', card: allyCardFromSave(app.reg, app.save, 'roran'), back: null });
    tap(app, inside(SOUND_BTN));
    expect(app.soundOn).toBe(true);
  });
});

describe('だいじなものの枠', () => {
  const withSave = (over: Partial<ReturnType<typeof newSave>>) => {
    const app = makeTestApp({ save: { ...newSave(testRegistry()), ...over } });
    enterSelect(app);
    return app;
  };

  it('10 をアイテム不足でクリアした後、まだの枠を押すとその手がかりが出る', () => {
    const app = withSave({ clearedStageIds: ['stage10'], items: ['pendant'] });
    tap(app, inside(itemSlot(1, 3)));
    expect(app.scene).toBe('storyTalk');
    expect(app.storyTalk!.talk.lines.map((l) => l.text).join()).toContain('『魔導士の塔』');
  });

  it('持っている枠は、押しても何も起きない', () => {
    const app = withSave({ clearedStageIds: ['stage10'], items: ['pendant'] });
    tap(app, inside(itemSlot(0, 3)));
    expect(app.scene).toBe('select');
  });

  it('不足の結末の後に 3 つそろったら、どの枠を押しても、10 へもう一度行く話が出る', () => {
    for (const i of [0, 1, 2]) {
      const app = withSave({ clearedStageIds: ['stage10'], items: ['pendant', 'book', 'flag'] });
      tap(app, inside(itemSlot(i, 3)));
      expect(app.scene).toBe('storyTalk');
      expect(app.storyTalk!.talk.lines.map((l) => l.text).join()).toContain('『ガルムの最後』');
    }
  });

  it('10 のクリア前と、真相の後は、押しても何も起きない', () => {
    for (const over of [{}, { items: ['pendant' as const] }, { truthSeen: true, items: ['pendant' as const, 'book' as const, 'flag' as const] }]) {
      const app = withSave(over);
      for (const i of [0, 1, 2, 3, 4, 5]) tap(app, inside(itemSlot(i, 'truthSeen' in over ? 6 : 3)));
      expect(app.scene).toBe('select');
    }
  });

  it('ザルバに会った後は、まだのザルバ用の枠を押すと手がかりが出る。持っている枠は何も起きない', () => {
    const over = { truthSeen: true, items: ['pendant', 'book', 'flag', 'water'] as SaveData['items'], readTalks: ['stage20/intro:1'] };
    const app = withSave(over);
    for (const i of [0, 1, 2, 3]) tap(app, inside(itemSlot(i, 6)));
    expect(app.scene).toBe('select');
    tap(app, inside(itemSlot(4, 6)));
    expect(app.scene).toBe('storyTalk');
    const text = app.storyTalk!.talk.lines.map((l) => l.text).join();
    expect(text).toContain('『まよいの森』');
    expect(text).not.toContain('『魔法使いの野営地』');
  });

  it('札を重ねている間は押せない', () => {
    const app = withSave({ clearedStageIds: ['stage10'] });
    openOverlay(app, { kind: 'card', card: allyCardFromSave(app.reg, app.save, 'roran'), back: null });
    tap(app, inside(itemSlot(0, 3)));
    expect(app.scene).toBe('select');
  });
});

describe('村をたずねる', () => {
  const cleared = (...ids: string[]) => {
    const app = makeTestApp({ save: { ...newSave(testRegistry()), clearedStageIds: ids } });
    enterSelect(app);
    return app;
  };

  it('村が 1 つなら、家のボタンですぐ会話が出る。戦いは始まらない', () => {
    const app = cleared('stage1', 'stage2');
    tap(app, inside(visitBtnIn(stageSlot(1))));
    expect([app.scene, app.overlay, app.session]).toEqual(['storyTalk', null, null]);
  });

  it('村が 2 つなら村人を選ぶと会話が出て、items・members・claimed・units は変わらず、readTalks だけ増える', () => {
    const app = cleared('stage1');
    const before = app.save;
    tap(app, inside(visitBtnIn(stageSlot(0))));
    expect([app.scene, app.overlay?.kind, app.session]).toEqual(['select', 'visit', null]);
    tap(app, inside(visitVillageSlot(1, 2)));
    expect(app.scene).toBe('storyTalk');
    for (let i = 0; i < 60 && app.scene === 'storyTalk'; i++) tap(app, { x: 270, y: 800 });
    expect(app.scene).toBe('select');
    expect(app.save.readTalks).toHaveLength(before.readTalks.length + 1);
    expect(app.save.readTalks.at(-1)).toMatch(/^stage1\/v2:/);
    expect({ ...app.save, readTalks: [] }).toEqual({ ...before, readTalks: [] });
  });
});
