import { describe, expect, it } from 'vitest';
import type { Unit } from '../../core/types';
import { mapToLogical } from '../../render/viewport';
import { portraitSlot } from '../shared/layout';
import type { App } from '../shared/app';
import { unitBody } from '../shared/map-pointer';
import { openOverlay } from '../shared/overlay-layer';
import { inside, placementApp, pointer, startButton, tap, testRegistry } from '../shared/test-app';
import { newSave } from '../../save/save';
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
