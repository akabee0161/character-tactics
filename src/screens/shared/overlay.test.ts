import { describe, expect, it } from 'vitest';
import { REFUSAL_SHAKE_MS, applySortieToggle, closeOverlay, newSortieOverlay, newVisitOverlay, overlayTap, refusalShake } from './overlay';
import type { SortieOverlay } from './overlay';
import { initialSortie, sortieCandidates } from '../../core/sortie';
import type { Rect } from '../../core/types';
import type { Overlay } from './overlay';
import { CARD_CLOSE_BTN, ENEMY_LIST_CLOSE_BTN, SORTIE_DECIDE_BTN, SORTIE_LIST_VIEW, STAT_CARD, enemyListBox, enemyListRow, sortieScrollMax, sortieSlot, sortieStrengthBtn, sortieStrengthHit, visitBox, visitCloseBtn, visitMemberSlot, visitVillageSlot } from './layout';
import { enemyCard } from './stat-card';
import { testRegistry } from '../../core/testing';

const card = enemyCard(testRegistry(), 'tatemochi', 1, 1);

describe('overlayTap', () => {
  it('カードの外を押すと閉じる。中を押しても何も起きない', () => {
    const o: Overlay = { kind: 'card', card, back: null };
    expect(overlayTap(o, { x: 5, y: 5 })).toEqual({ type: 'close' });
    expect(overlayTap(o, { x: STAT_CARD.x + 20, y: STAT_CARD.y + 20 })).toEqual({ type: 'none' });
    expect(overlayTap(o, { x: CARD_CLOSE_BTN.x + 5, y: CARD_CLOSE_BTN.y + 5 })).toEqual({ type: 'close' });
  });

  it('敵の一覧の行を押すとそのカードが開く', () => {
    const list: Overlay = { kind: 'enemies', title: 't', enemies: [{ defId: 'tatemochi', name: '盾持ち', count: 1 }], cards: [card] };
    const r = enemyListRow(0);
    expect(overlayTap(list, { x: r.x + 5, y: r.y + 5 })).toEqual({ type: 'open', card });
  });

  it('敵の一覧は、行の無い所（見出し）は何も起きず、× と箱の外で閉じる', () => {
    const list: Overlay = { kind: 'enemies', title: 't', enemies: [{ defId: 'tatemochi', name: '盾持ち', count: 1 }], cards: [card] };
    const box = enemyListBox(1);
    expect(overlayTap(list, { x: box.x + 20, y: box.y + 20 })).toEqual({ type: 'none' });
    expect(overlayTap(list, { x: ENEMY_LIST_CLOSE_BTN.x + 5, y: ENEMY_LIST_CLOSE_BTN.y + 5 })).toEqual({ type: 'close' });
    expect(overlayTap(list, { x: box.x + 20, y: box.y + box.h + 10 })).toEqual({ type: 'close' });
  });
});

describe('closeOverlay', () => {
  it('カードを閉じると開いた元の一覧へ戻り、一覧を閉じると何も残らない', () => {
    const list: Overlay = { kind: 'enemies', title: 't', enemies: [], cards: [] };
    expect(closeOverlay({ kind: 'card', card, back: list })).toBe(list);
    expect(closeOverlay({ kind: 'card', card, back: null })).toBeNull();
    expect(closeOverlay(list)).toBeNull();
  });
});

describe('出撃の一覧', () => {
  const reg = testRegistry();
  const stage = reg.stages.find((s) => s.id === 'stage8')!;
  const M9 = ['ally05', 'ally07', 'ally09', 'ally12', 'ally10', 'ally06', 'ally11', 'ally16'];
  const candidates = sortieCandidates(reg, stage, M9);
  const make = (chosen: string[]): SortieOverlay => newSortieOverlay(stage, candidates, chosen);
  const full = initialSortie(reg, stage, M9, []);
  const center = (r: Rect) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });

  it('枠を押すと toggle、強さを押すと strength', () => {
    const o = make(full);
    const slot = sortieSlot(1);
    expect(overlayTap(o, { x: slot.x + 10, y: slot.y + 10 })).toEqual({ type: 'toggle', id: candidates[1] });
    expect(overlayTap(o, center(sortieStrengthBtn(slot)))).toEqual({ type: 'strength', id: candidates[1] });
  });
  it('「強さ」の当たり判定は見た目より広く、見た目を含み、枠の中に収まる', () => {
    const slot = sortieSlot(0);
    const hit = sortieStrengthHit(slot);
    const btn = sortieStrengthBtn(slot);
    expect(hit.w * hit.h).toBeGreaterThan(btn.w * btn.h);
    expect(hit.x).toBeLessThanOrEqual(btn.x);
    expect(hit.y).toBeLessThanOrEqual(btn.y);
    expect(hit.x + hit.w).toBeGreaterThanOrEqual(btn.x + btn.w);
    expect(hit.y + hit.h).toBeGreaterThanOrEqual(btn.y + btn.h);
    expect(hit.x).toBeGreaterThanOrEqual(slot.x);
    expect(hit.y).toBeGreaterThanOrEqual(slot.y);
    expect(hit.x + hit.w).toBeLessThanOrEqual(slot.x + slot.w);
    expect(hit.y + hit.h).toBeLessThanOrEqual(slot.y + slot.h);
  });
  it('「強さ」の見た目のすぐ上・左を押してもカードが開く。枠の左半分は入れ外しのまま', () => {
    const o = make(full);
    const slot = sortieSlot(1);
    const btn = sortieStrengthBtn(slot);
    expect(overlayTap(o, { x: btn.x + btn.w / 2, y: btn.y - 8 })).toEqual({ type: 'strength', id: candidates[1] });
    expect(overlayTap(o, { x: btn.x - 8, y: btn.y + btn.h / 2 })).toEqual({ type: 'strength', id: candidates[1] });
    expect(overlayTap(o, { x: slot.x + 10, y: slot.y + slot.h - 10 })).toEqual({ type: 'toggle', id: candidates[1] });
    expect(overlayTap(o, { x: slot.x + slot.w / 2 - 4, y: slot.y + 10 })).toEqual({ type: 'toggle', id: candidates[1] });
  });
  it('一覧の外を押しても閉じない', () => {
    expect(overlayTap(make(full), { x: 2, y: 2 })).toEqual({ type: 'none' });
  });
  it('決めるで decide。0 人のときは押せない', () => {
    expect(overlayTap(make(full), center(SORTIE_DECIDE_BTN))).toEqual({ type: 'decide' });
    expect(overlayTap(make([]), center(SORTIE_DECIDE_BTN))).toEqual({ type: 'none' });
  });
  it('候補の数より後ろの枠は何も起きない', () => {
    const slot = sortieSlot(candidates.length);
    expect(overlayTap(make(full), center(slot))).toEqual({ type: 'none' });
  });
  it('上限（説得のあるステージは 7 人）で入れようとすると、断りの理由は full', () => {
    const o = applySortieToggle(make(full), 'ally12', 1000);
    expect(o.chosen).toEqual(full);
    expect(o.refusal).toEqual({ reason: 'full', id: 'ally12', at: 1000 });
  });
  it('外せない仲間を外そうとすると断りの理由は locked', () => {
    const o = applySortieToggle(make(full), 'roran', 1000);
    expect(o.chosen).toEqual(full);
    expect(o.refusal).toEqual({ reason: 'locked', id: 'roran', at: 1000 });
  });
  it('入れ直すと断りの理由が消える', () => {
    const refused = applySortieToggle(make(full), 'ally12', 1000);
    const removed = applySortieToggle(refused, 'gau', 1000);
    expect(removed.refusal).toBeNull();
    expect(removed.chosen).not.toContain('gau');
    expect(applySortieToggle(removed, 'ally12', 1000).chosen).toContain('ally12');
  });
  it('断ったときのゆれは、始めと REFUSAL_SHAKE_MS の後は 0、その間は動く', () => {
    const r = { reason: 'full', id: 'x', at: 1000 } as const;
    expect(refusalShake(r, 1000)).toBe(0);
    expect(Math.abs(refusalShake(r, 1000 + REFUSAL_SHAKE_MS / 8))).toBeGreaterThan(3);
    expect(refusalShake(r, 1000 + REFUSAL_SHAKE_MS)).toBe(0);
  });
  it('カードを閉じると、選択中の一覧に戻る', () => {
    const o = applySortieToggle(make(full), 'gau', 1000);
    const back = closeOverlay({ kind: 'card', card, back: o });
    expect(back).toBe(o);
    expect((back as SortieOverlay).chosen).toEqual(o.chosen);
  });
});

describe('出撃の一覧の縦送りと押した場所', () => {
  const reg = testRegistry();
  const stage = reg.stages.find((s) => s.id === 'stage8')!;
  const ids = Array.from({ length: 18 }, (_, i) => `u${i}`);
  const make = (scrollY: number): SortieOverlay => ({ ...newSortieOverlay(stage, ids, []), scrollY });
  const center = (r: Rect) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });

  it('送った量の分だけ枠はずれる。送った後の 16 人目の枠は toggle、「強さ」は strength', () => {
    const max = sortieScrollMax(18);
    const slot = sortieSlot(15, max);
    expect(overlayTap(make(max), { x: slot.x + 10, y: slot.y + 10 })).toEqual({ type: 'toggle', id: 'u15' });
    expect(overlayTap(make(max), center(sortieStrengthBtn(slot)))).toEqual({ type: 'strength', id: 'u15' });
  });

  it('送っていないときの 16 人目の枠の位置（見える範囲の外）は何も起きない', () => {
    const slot = sortieSlot(15, 0);
    expect(overlayTap(make(0), center(slot))).toEqual({ type: 'none' });
  });

  it('見える範囲より上に送り出された枠の位置を押しても何も起きない', () => {
    const max = sortieScrollMax(18);
    const hidden = sortieSlot(0, max);
    expect(hidden.y).toBeLessThan(SORTIE_LIST_VIEW.y);
    expect(overlayTap(make(max), { x: hidden.x + 10, y: SORTIE_LIST_VIEW.y - 5 })).toEqual({ type: 'none' });
  });

  it('「決める」は送りに関係なく decide', () => {
    const o = { ...make(sortieScrollMax(18)), chosen: ['u0'] };
    expect(overlayTap(o, center(SORTIE_DECIDE_BTN))).toEqual({ type: 'decide' });
  });
});

describe('村をたずねる重ねる画面', () => {
  const reg = testRegistry();
  const one = reg.stages.find((s) => s.id === 'stage1')!;
  const stage = { ...one, villages: [one.villages[0]!, { ...one.villages[0]!, id: 'v2' }] };
  const center = (r: Rect) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });
  const pick = newVisitOverlay(stage, ['roran', 'gau']);

  it('村が 2 つなら村を選んでから仲間、1 つならすぐ仲間。× は 1 段ずつ戻る', () => {
    expect(pick.villageId).toBeNull();
    expect(overlayTap(pick, center(visitVillageSlot(1, 2)))).toEqual({ type: 'village', id: 'v2' });
    const people = { ...pick, villageId: 'v2' };
    expect(overlayTap(people, center(visitMemberSlot(1)))).toEqual({ type: 'visitor', id: 'gau' });
    expect(overlayTap(people, center(visitMemberSlot(2)))).toEqual({ type: 'none' });
    expect(closeOverlay(people)).toEqual(pick);
    expect(closeOverlay(pick)).toBeNull();
    const only = newVisitOverlay({ ...stage, villages: [stage.villages[0]!] }, ['roran']);
    expect(only.villageId).toBe('v1');
    expect(closeOverlay(only)).toBeNull();
  });

  it('× と箱の外は閉じる', () => {
    for (const o of [pick, { ...pick, villageId: 'v1' }]) {
      const box = visitBox(o.villageId === null);
      expect(overlayTap(o, center(visitCloseBtn(box)))).toEqual({ type: 'close' });
      expect(overlayTap(o, { x: 270, y: box.y - 10 })).toEqual({ type: 'close' });
    }
  });

  it('18 人の枠も村の枠も、箱の中で重ならない', () => {
    const inBox = (r: Rect, b: Rect) => r.x >= b.x && r.y >= b.y && r.x + r.w <= b.x + b.w && r.y + r.h <= b.y + b.h;
    const apart = (a: Rect, b: Rect) => a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;
    const sets: [Rect[], Rect][] = [
      [Array.from({ length: 18 }, (_, i) => visitMemberSlot(i)), visitBox(false)],
      [[0, 1].map((i) => visitVillageSlot(i, 2)), visitBox(true)],
    ];
    for (const [slots, box] of sets) {
      const all = [...slots, visitCloseBtn(box)];
      all.forEach((r, i) => {
        expect(inBox(r, box)).toBe(true);
        for (const other of all.slice(i + 1)) expect(apart(r, other)).toBe(true);
      });
    }
  });
});
