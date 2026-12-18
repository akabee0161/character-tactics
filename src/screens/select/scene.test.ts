import { describe, expect, it } from 'vitest';
import { TAP_SLOP } from '../../ui/input';
import { STAGE_LIST_VIEW, rosterSlot, stageListContentH, stageSlot } from '../../ui/layout';
import { maxScroll } from '../../ui/scroll';
import { openOverlay } from '../shared/overlay-layer';
import { inside, makeTestApp, pointer, tap } from '../shared/test-app';
import { enterSelect } from './scene';

function selectApp() {
  const app = makeTestApp();
  enterSelect(app);
  return app;
}

/** ステージ 1 の枠の左上寄り（「敵を 見る」の外） */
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

  it('仲間の枠で札が開き、開いている間は一覧を押してもステージは始まらない', () => {
    const app = selectApp();
    tap(app, inside(rosterSlot(0)));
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
    pointer(app, 'down', inside(rosterSlot(0)), 2);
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
