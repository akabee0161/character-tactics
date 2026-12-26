import { describe, expect, it } from 'vitest';
import type { Unit } from '../../core/types';
import { mapToLogical } from '../../render/viewport';
import { portraitSlot } from '../shared/layout';
import type { App } from '../shared/app';
import { unitBody } from '../shared/map-pointer';
import { openOverlay } from '../shared/overlay-layer';
import { inside, placementApp, pointer, startButton, tap, testRegistry } from '../shared/test-app';
import { newSave } from '../../save/save';
import { TAP_SLOP } from '../shared/input';
import { SORTIE_DECIDE_BTN, SORTIE_LIST_VIEW, sortieScrollMax, sortieSlot, sortieStrengthBtn } from '../shared/layout';
import type { SortieOverlay } from '../shared/overlay';
import { SORTIE_BTN, START_BTN } from './layout';

function players(app: App): Unit[] {
  return app.session!.battle.units.filter((u) => u.side === 'player');
}

/** その仲間の絵の中心（論理座標）。ここを押すと仲間を掴む */
function onUnit(app: App, u: Unit) {
  return mapToLogical(unitBody(app.reg, u));
}

describe('配置', () => {
  it('「始める」で戦闘へ。出撃をセーブに残し、挑み直しのために出撃と置き場所を覚える', () => {
    const app = placementApp();
    const ids = players(app).map((u) => u.defId);
    tap(app, inside(startButton(app)));
    expect(app.scene).toBe('battle');
    expect(app.save.sortie).toEqual(ids);
    expect(app.retryStart?.stageId).toBe(app.session!.stageId);
    expect([...app.retryStart!.positions.keys()]).toEqual(ids);
    expect(app.services.storage.written()).not.toBeNull();
  });

  it('顔の枠で札が開き、開いている間はマップで仲間を引いても動かない', () => {
    const app = placementApp();
    tap(app, inside(portraitSlot(0)));
    expect(app.overlay?.kind).toBe('card');
    const u = players(app)[0]!;
    const before = { ...u.pos };
    const from = onUnit(app, u);
    pointer(app, 'down', from);
    pointer(app, 'move', { x: from.x + 40, y: from.y });
    pointer(app, 'up', { x: from.x + 40, y: from.y });
    expect(u.pos).toEqual(before);
    expect(app.session!.pointerStart).toBeNull();
  });

  it('1 本目の指で仲間を掴んでいる間に、2 本目の指で押しても 1 本目のジェスチャが続く', () => {
    const app = placementApp();
    const [a, b] = players(app);
    pointer(app, 'down', onUnit(app, a!), 1);
    expect(app.session!.pointerStart?.pointerId).toBe(1);
    pointer(app, 'down', onUnit(app, b!), 2);
    pointer(app, 'down', inside(portraitSlot(0)), 2);
    expect(app.session!.pointerStart?.pointerId).toBe(1);
    expect(app.session!.pointerStart?.uid).toBe(a!.uid);
    expect(app.overlay).toBeNull();
  });

  it('「始める」のセーブは hasSave も立てる。書けない環境では前の値のまま戦闘へ進む', () => {
    const ok = placementApp();
    expect(ok.hasSave).toBe(false);
    tap(ok, inside(startButton(ok)));
    expect(ok.hasSave).toBe(true);
    const ng = placementApp(0, { failWrites: true });
    tap(ng, inside(startButton(ng)));
    expect(ng.scene).toBe('battle');
    expect(ng.hasSave).toBe(false);
  });

  it('1 本目の指で仲間を掴んでいる間に、2 本目の指で「出撃を 選ぶ」を押すと、一覧が開き 1 本目の操作は終わる', () => {
    const reg = testRegistry();
    const save = { ...newSave(reg), members: [...reg.units.keys()] };
    const index = reg.stages.findIndex((_, i) => startButton(placementApp(i, { save })) === START_BTN);
    expect(index).toBeGreaterThanOrEqual(0);
    const app = placementApp(index, { save });
    pointer(app, 'down', onUnit(app, players(app)[0]!), 1);
    expect(app.session!.pointerStart?.pointerId).toBe(1);
    pointer(app, 'down', inside(SORTIE_BTN), 2);
    expect(app.overlay?.kind).toBe('sortie');
    expect(app.session!.pointerStart).toBeNull();
    expect(app.session!.dragMap).toBeNull();
  });

  it('マップを引いている途中に重ねる物を開くと、引いていた操作は終わる', () => {
    const app = placementApp();
    pointer(app, 'down', onUnit(app, players(app)[0]!));
    expect(app.session!.pointerStart).not.toBeNull();
    openOverlay(app, { kind: 'card', card: { name: 'x' } as never, back: null });
    expect(app.session!.pointerStart).toBeNull();
    expect(app.session!.dragMap).toBeNull();
  });

  it('仲間を押して離すと選ぶ。もう一度押して離すと選びを外す', () => {
    const app = placementApp();
    const u = players(app)[0]!;
    tap(app, onUnit(app, u));
    expect(app.session!.selected).toBe(u.uid);
    tap(app, onUnit(app, u));
    expect(app.session!.selected).toBeNull();
  });
});

describe('出撃の一覧の縦送り（18 人）', () => {
  /** 出撃を選べるステージの配置で、「出撃を 選ぶ」を押して一覧を開いた App */
  function sortieApp18() {
    const reg = testRegistry();
    const probe = { allies: 18 };
    const index = reg.stages.findIndex((_, i) => startButton(placementApp(i, probe)) === START_BTN);
    expect(index).toBeGreaterThanOrEqual(0);
    const app = placementApp(index, probe);
    tap(app, inside(SORTIE_BTN));
    expect(app.overlay?.kind).toBe('sortie');
    return app;
  }
  const sortie = (app: App) => app.overlay as SortieOverlay;
  const SLIDE = TAP_SLOP + 1;
  const slide = (app: App, from: { x: number; y: number }, dy: number) => {
    const to = { x: from.x, y: from.y + dy };
    pointer(app, 'down', from);
    pointer(app, 'move', to);
    pointer(app, 'up', to);
  };
  const inList = (dx: number, dy: number) => inside(SORTIE_LIST_VIEW, dx, dy);

  it('候補は 18 人で、送れる量は 0 より大きい。開いた直後は送っていない', () => {
    const app = sortieApp18();
    expect(sortie(app).candidates).toHaveLength(18);
    expect(sortieScrollMax(18)).toBeGreaterThan(0);
    expect(sortie(app).scrollY).toBe(0);
    expect(sortie(app).drag).toBeNull();
  });

  it('枠の並びを TAP_SLOP + 1 以上動かして離すと、入れ外しはされず、送りの量が変わる', () => {
    const app = sortieApp18();
    const before = [...sortie(app).chosen];
    slide(app, inside(sortieSlot(4, 0)), -SLIDE);
    expect(sortie(app).chosen).toEqual(before);
    expect(sortie(app).refusal).toBeNull();
    expect(sortie(app).scrollY).toBe(SLIDE);
    expect(sortie(app).drag).toBeNull();
  });

  it('送れる量より先へは送れない', () => {
    const app = sortieApp18();
    slide(app, inList(100, 380), -380);
    expect(sortie(app).scrollY).toBe(sortieScrollMax(18));
  });

  it('送った後に 17 人目の枠を押すと、その仲間が入る', () => {
    const app = sortieApp18();
    slide(app, inList(100, 380), -380);
    app.overlay = { ...sortie(app), chosen: [] };
    const max = sortie(app).scrollY;
    const id = sortie(app).candidates[16]!;
    tap(app, inside(sortieSlot(16, max), 20, 20));
    expect(sortie(app).chosen).toEqual([id]);
  });

  it('送った後に 17 人目の「強さ」を押すと、その仲間のカードが開き、閉じると送った位置の一覧へ戻る', () => {
    const app = sortieApp18();
    slide(app, inList(100, 380), -380);
    const max = sortie(app).scrollY;
    tap(app, inside(sortieStrengthBtn(sortieSlot(16, max))));
    expect(app.overlay?.kind).toBe('card');
    tap(app, { x: 5, y: 5 });
    expect(app.overlay?.kind).toBe('sortie');
    expect(sortie(app).scrollY).toBe(max);
  });

  it('送った後に見える範囲の外（見出しの所に隠れた 1 人目の枠の位置）を押しても何も起きない', () => {
    const app = sortieApp18();
    slide(app, inList(100, 380), -380);
    const before = [...sortie(app).chosen];
    const hidden = sortieSlot(0, sortie(app).scrollY);
    expect(hidden.y).toBeLessThan(SORTIE_LIST_VIEW.y);
    tap(app, { x: hidden.x + 20, y: SORTIE_LIST_VIEW.y - 10 });
    expect(sortie(app).chosen).toEqual(before);
    expect(sortie(app).refusal).toBeNull();
  });

  it('「決める」は送った位置に関係なく押せる', () => {
    const app = sortieApp18();
    slide(app, inList(100, 380), -380);
    tap(app, inside(SORTIE_DECIDE_BTN));
    expect(app.overlay).toBeNull();
  });

  it('枠の並びを送っている間に 2 本目の指で枠を押しても、送りは続き、入れ外しは起きない', () => {
    const app = sortieApp18();
    const before = [...sortie(app).chosen];
    const from = inList(100, 200);
    pointer(app, 'down', from, 1);
    tap(app, inside(sortieSlot(4, 0)), 2);
    expect(sortie(app).chosen).toEqual(before);
    expect(sortie(app).drag?.pointerId).toBe(1);
    pointer(app, 'move', { x: from.x, y: from.y - 30 }, 1);
    expect(sortie(app).scrollY).toBe(30);
  });

  it('送っている途中の指が取り消されたら、送りを終える（送った量は残る）', () => {
    const app = sortieApp18();
    const from = inList(100, 200);
    pointer(app, 'down', from);
    pointer(app, 'move', { x: from.x, y: from.y - 30 });
    pointer(app, 'cancel', { x: from.x, y: from.y - 30 });
    expect(sortie(app).drag).toBeNull();
    expect(sortie(app).scrollY).toBe(30);
  });

  it('送っている途中に 2 本目の指で「決める」を押して閉じても、あとで 1 本目の指が離れて動いても壊れない', () => {
    const app = sortieApp18();
    const from = inList(100, 200);
    pointer(app, 'down', from, 1);
    tap(app, inside(SORTIE_DECIDE_BTN), 2);
    expect(app.overlay).toBeNull();
    pointer(app, 'move', { x: from.x, y: from.y - 30 }, 1);
    pointer(app, 'up', { x: from.x, y: from.y - 30 }, 1);
    expect(app.overlay).toBeNull();
    expect(app.scene).toBe('placement');
  });

  it('15 人のときは送れず、動かして離しても送りの量は 0 のまま', () => {
    const reg = testRegistry();
    // roster 4 人 + 加わる仲間 11 人 = 15 人（ガルムを入れると 16 人になって送れる）
    const save = { ...newSave(reg), members: [...reg.units.keys()].filter((id) => id !== 'ally17') };
    const index = reg.stages.findIndex((_, i) => startButton(placementApp(i, { save })) === START_BTN);
    const app = placementApp(index, { save });
    tap(app, inside(SORTIE_BTN));
    slide(app, inList(100, 200), -50);
    expect(sortie(app).scrollY).toBe(0);
  });
});

describe('出撃の一覧: 横に大きく動かしたときは入れ外しにならない', () => {
  it('枠を押して、横に隣の枠まで動かして離しても、どちらの枠も切り替わらない', () => {
    const reg = testRegistry();
    const probe = { allies: 18 };
    const index = reg.stages.findIndex((_, i) => startButton(placementApp(i, probe)) === START_BTN);
    const app = placementApp(index, probe);
    tap(app, inside(SORTIE_BTN));
    const o = () => app.overlay as SortieOverlay;
    const before = [...o().chosen];
    const a = inside(sortieSlot(4, 0), 10, 10);
    const b = inside(sortieSlot(5, 0), 10, 10);
    pointer(app, 'down', a);
    pointer(app, 'move', b);
    pointer(app, 'up', b);
    expect(o().chosen).toEqual(before);
    expect(o().refusal).toBeNull();
  });
});

describe('出撃の一覧: 一度 TAP_SLOP を超えて動かしたら、開始点へ戻して離してもタップにしない', () => {
  it('枠を押して、送ってから開始点へ戻して離しても、入れ外しにならない', () => {
    const reg = testRegistry();
    const probe = { allies: 18 };
    const index = reg.stages.findIndex((_, i) => startButton(placementApp(i, probe)) === START_BTN);
    const app = placementApp(index, probe);
    tap(app, inside(SORTIE_BTN));
    const o = () => app.overlay as SortieOverlay;
    const before = [...o().chosen];
    const from = inside(sortieSlot(4, 0), 10, 10);
    pointer(app, 'down', from);
    pointer(app, 'move', { x: from.x, y: from.y - 40 });
    pointer(app, 'move', from);
    pointer(app, 'up', from);
    expect(o().chosen).toEqual(before);
    expect(o().refusal).toBeNull();
  });
});
