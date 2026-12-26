import { describe, expect, it } from 'vitest';
import type { StageDef } from '../engine/schema/stage';
import type { VillageDef } from '../engine/schema/stage-events';
import { DEFAULT_LEGEND } from '../engine/schema/stage-map';
import type { StageItemDef } from '../engine/schema/stage-items';
import { ITEM_RANGE, MAX_PARTY } from './constants';
import {
  completeRecruit, isVisiting, itemsOnField, rewardKey, updateItems, updatePersuasions, updateVillages, VILLAGE_DONE_TEXT,
} from './events';
import { step } from './sim';
import { beginBattle, createBattleState, statsForLevel } from './state';
import { reachOf, testRegistry } from './testing';
import type { BattleState, Unit } from './types';

const V_COL = 5;
const V_ROW = 5;

/** 実ステージの写し。(V_COL, V_ROW) のマスを通れない V にして、そこへ村を置く */
function fresh(villages: VillageDef[], claimedBefore: string[] = [], members: string[] = []): BattleState {
  const reg = testRegistry();
  const base = reg.stages[0]!;
  const mapRows = base.mapRows.map((row, y) =>
    y === V_ROW ? row.slice(0, V_COL) + 'V' + row.slice(V_COL + 1) : row,
  );
  const stage: StageDef = {
    ...base,
    mapRows,
    legend: { ...DEFAULT_LEGEND, V: { terrain: null, walkable: false } },
    villages,
  };
  const progress: Record<string, { level: number; xp: number }> = {};
  for (const id of reg.units.keys()) progress[id] = { level: 1, xp: 0 };
  const s = createBattleState(reg, stage, { units: progress, members, claimed: claimedBefore }, 1);
  beginBattle(s);
  return s;
}

const village = (effect: VillageDef['effect'], id = 'v1'): VillageDef => ({
  id, col: V_COL, row: V_ROW, text: 'むらだ', npc: null, talk: [], effect,
});

const NEAR = { x: V_COL * 32 - 8, y: V_ROW * 32 + 16 };
const FAR = { x: 60, y: 400 };

function players(s: BattleState): Unit[] {
  return s.units.filter((u) => u.side === 'player');
}

function placeAll(s: BattleState, pos: { x: number; y: number }): void {
  for (const u of players(s)) u.pos = { ...pos };
}

describe('isVisiting', () => {
  const v = village({ type: 'talk' });
  it('村のマスの四角を少し広げた中なら訪れている', () => {
    expect(isVisiting(32, { x: 142, y: 176 }, v)).toBe(true);
    expect(isVisiting(32, { x: 141, y: 176 }, v)).toBe(false);
  });

  it('隣のマスの中心（縁から 16px）に立てば訪れ、2 マス離れた中心（縁から 48px）では訪れない', () => {
    // 村は (5,5) のマス（x 160〜192, y 160〜192）。隣のマスの中心は x=144 / 208、y=144 / 208
    expect(isVisiting(32, { x: 144, y: 176 }, v)).toBe(true);
    expect(isVisiting(32, { x: 208, y: 176 }, v)).toBe(true);
    expect(isVisiting(32, { x: 176, y: 144 }, v)).toBe(true);
    expect(isVisiting(32, { x: 176, y: 208 }, v)).toBe(true);
    expect(isVisiting(32, { x: 112, y: 176 }, v)).toBe(false);
    expect(isVisiting(32, { x: 240, y: 176 }, v)).toBe(false);
  });
});

describe('rewardKey', () => {
  it('ステージと村の id をつなぐ', () => {
    expect(rewardKey('stage1', 'v1')).toBe('stage1/v1');
  });
});

describe('updateVillages', () => {
  it('村の隣に着くと訪れる', () => {
    const s = fresh([village({ type: 'talk' })]);
    placeAll(s, FAR);
    players(s)[0]!.pos = { ...NEAR };
    updateVillages(s);
    expect(s.visited).toEqual(['v1']);
    expect(s.events).toEqual([
      { type: 'villageVisited', uid: players(s)[0]!.uid, defId: players(s)[0]!.defId, villageId: 'v1', text: 'むらだ', fresh: true },
    ]);
  });

  it('離れていると訪れない', () => {
    const s = fresh([village({ type: 'talk' })]);
    placeAll(s, FAR);
    updateVillages(s);
    expect(s.visited).toEqual([]);
    expect(s.events).toEqual([]);
  });

  it('2 つの村に同時に着いたら 1 tick に 1 つずつ（会話は 1 tick に 1 つしか出せない）', () => {
    const s = fresh([village({ type: 'talk' }), { ...village({ type: 'talk' }), id: 'v2' }]);
    placeAll(s, FAR);
    players(s)[0]!.pos = { ...NEAR };
    updateVillages(s);
    expect(s.visited).toEqual(['v1']);
    s.events = [];
    updateVillages(s);
    expect(s.visited).toEqual(['v1', 'v2']);
    expect(s.events).toHaveLength(1);
  });

  it('倒れた味方は訪れない', () => {
    const s = fresh([village({ type: 'talk' })]);
    placeAll(s, FAR);
    players(s)[0]!.pos = { ...NEAR };
    players(s)[0]!.hp = 0;
    updateVillages(s);
    expect(s.visited).toEqual([]);
  });

  it('同じ村は 2 回訪れない', () => {
    const s = fresh([village({ type: 'talk' })]);
    placeAll(s, FAR);
    players(s)[0]!.pos = { ...NEAR };
    updateVillages(s);
    s.events = [];
    updateVillages(s);
    expect(s.events).toEqual([]);
  });

  it('回復は全員に効く', () => {
    const s = fresh([village({ type: 'heal' })]);
    placeAll(s, FAR);
    for (const u of players(s)) u.hp = 1;
    players(s)[0]!.pos = { ...NEAR };
    updateVillages(s);
    for (const u of players(s)) expect(u.hp).toBe(u.maxHp);
  });

  it('攻撃力アップは訪れた人だけ', () => {
    const s = fresh([village({ type: 'powerUp', amount: 3 })]);
    placeAll(s, FAR);
    players(s)[0]!.pos = { ...NEAR };
    updateVillages(s);
    expect(players(s)[0]!.stagePower).toBe(3);
    for (const u of players(s).slice(1)) expect(u.stagePower).toBe(0);
  });

  it('経験値は一度きり', () => {
    const s = fresh([village({ type: 'xp', amount: 1 })]);
    placeAll(s, FAR);
    const u = players(s)[0]!;
    u.pos = { ...NEAR };
    const before = u.xp;
    updateVillages(s);
    expect(u.xp).toBe(before + 1);
    expect(s.claimed).toEqual([rewardKey(s.stage.id, 'v1')]);
    expect(s.events[0]).toMatchObject({ type: 'villageVisited', text: 'むらだ' });

    const t = fresh([village({ type: 'xp', amount: 1 })], [rewardKey(fresh([]).stage.id, 'v1')]);
    placeAll(t, FAR);
    const w = players(t)[0]!;
    w.pos = { ...NEAR };
    const xp = w.xp;
    updateVillages(t);
    expect(w.xp).toBe(xp);
    expect(t.claimed).toEqual([]);
    expect(t.events[0]).toMatchObject({ type: 'villageVisited', text: VILLAGE_DONE_TEXT });
  });

  it('能力値の村で守りが上がり statBonus に残る', () => {
    const s = fresh([village({ type: 'stat', stat: 'guard', amount: 2 })]);
    placeAll(s, FAR);
    const u = players(s)[0]!;
    u.pos = { ...NEAR };
    const guard = u.guard;
    updateVillages(s);
    expect(u.guard).toBe(guard + 2);
    expect(u.statBonus.guard).toBe(2);
    expect(s.claimed).toEqual([rewardKey(s.stage.id, 'v1')]);
  });

  it('最大 HP の村は現在 HP も上げる', () => {
    const s = fresh([village({ type: 'stat', stat: 'maxHp', amount: 4 })]);
    placeAll(s, FAR);
    const u = players(s)[0]!;
    u.pos = { ...NEAR };
    const hp = u.hp;
    const maxHp = u.maxHp;
    updateVillages(s);
    expect(u.maxHp).toBe(maxHp + 4);
    expect(u.hp).toBe(hp + 4);
  });

  it('2 人が同時に着いても効果は 1 回', () => {
    const s = fresh([village({ type: 'powerUp', amount: 3 })]);
    placeAll(s, FAR);
    const [a, b] = players(s);
    a!.pos = { ...NEAR };
    b!.pos = { ...NEAR };
    updateVillages(s);
    expect(a!.stagePower).toBe(3);
    expect(b!.stagePower).toBe(0);
    expect(s.events.filter((e) => e.type === 'villageVisited')).toHaveLength(1);
  });

  const recruit = (unitId: string) => ({
    type: 'recruit' as const,
    recruit: { unitId, level: 1, talk: [{ speaker: null, lineId: null, text: 'よろしく' }] },
  });

  it('仲間の村は pendingRecruit を立て、シムが止まる', () => {
    const s = fresh([{ ...village(recruit('ghost')), text: null }]);
    placeAll(s, FAR);
    const u = players(s)[0]!;
    u.pos = { ...NEAR };
    updateVillages(s);
    expect(s.visited).toEqual(['v1']);
    expect(s.pendingRecruit).not.toBeNull();
    expect(s.pendingRecruit!.recruit.unitId).toBe('ghost');
    expect(s.pendingRecruit!.foeUid).toBeNull();
    expect(s.events).toEqual([]);

    const time = s.time;
    step(s, [], 1 / 30);
    expect(s.time).toBe(time);
  });

  it('加入済みの仲間の村は pendingRecruit を立てない。text があればその文、無ければ受け取り済みの文を出す', () => {
    const s = fresh([{ ...village(recruit('roran')), text: null }]);
    placeAll(s, FAR);
    players(s)[0]!.pos = { ...NEAR };
    updateVillages(s);
    expect(s.pendingRecruit).toBeNull();
    expect(s.visited).toEqual(['v1']);
    // 加入の村は text を書けない（null）ので、受け取り済みの文を 1 行だけ出す（止めない）
    expect(s.events).toEqual([
      expect.objectContaining({ type: 'villageVisited', text: VILLAGE_DONE_TEXT, fresh: false }),
    ]);

    const s2 = fresh([{ ...village(recruit('roran')), text: 'もう 仲間だ' }]);
    placeAll(s2, FAR);
    players(s2)[0]!.pos = { ...NEAR };
    updateVillages(s2);
    expect(s2.events[0]).toMatchObject({ type: 'villageVisited', text: 'もう 仲間だ' });
  });

  it('セーブで加入済みの仲間は、場にいなくても村で再加入しない', () => {
    // 'ghost' は members にいるが units に無く、場には出ない
    const s = fresh([{ ...village(recruit('ghost')), text: null }], [], ['ghost']);
    placeAll(s, FAR);
    players(s)[0]!.pos = { ...NEAR };
    updateVillages(s);
    expect(s.pendingRecruit).toBeNull();
  });

  it('加入の会話の間は加入の村を訪れ済みにせず、会話が終わった次の tick で加入が始まる', () => {
    const s = fresh([{ ...village(recruit('ghost')), text: null }]);
    placeAll(s, FAR);
    players(s)[0]!.pos = { ...NEAR };
    const other = { recruit: { unitId: 'ally05', level: 1, talk: [] }, pos: { x: 1, y: 2 }, foeUid: null, village: null };
    s.pendingRecruit = other;
    updateVillages(s);
    expect(s.visited).toEqual([]);
    expect(s.pendingRecruit).toBe(other);
    s.pendingRecruit = null;
    updateVillages(s);
    expect(s.visited).toEqual(['v1']);
    expect(s.pendingRecruit!.recruit.unitId).toBe('ghost');
  });
});

/** 説得の相手を 1 人置いた状態。相手は離れた場所に置き、ローランが persuader */
function withPersuasion(): { s: BattleState; foe: Unit } {
  const s = fresh([]);
  const foe = s.units.find((u) => u.side === 'enemy' && u.defId === 'narazumono')!;
  s.stage = {
    ...s.stage,
    persuasions: [{
      foeId: 'narazumono', pos: { ...foe.pos }, ai: { kind: 'aggressive' }, persuader: 'roran',
      unitId: 'ally05', level: 3, talk: [{ speaker: 'ally05', text: 'こんにちは', lineId: null }],
    }],
  };
  foe.persuasion = 0;
  for (const u of s.units) if (u.side === 'enemy' && u !== foe) u.retired = true;
  placeAll(s, FAR);
  foe.pos = { x: 300, y: 300 };
  return { s, foe };
}

const roranOf = (s: BattleState): Unit => players(s).find((u) => u.defId === 'roran')!;

describe('updatePersuasions', () => {
  it('決められた仲間が 64px 以内に入ると説得が始まる（village は null）', () => {
    const { s, foe } = withPersuasion();
    roranOf(s).pos = { x: 364, y: 300 };
    updatePersuasions(s);
    expect(s.pendingRecruit).toEqual({ recruit: s.stage.persuasions[0], pos: { x: 300, y: 300 }, foeUid: foe.uid, village: null });
  });

  it('64px より遠いと始まらない', () => {
    const { s } = withPersuasion();
    roranOf(s).pos = { x: 365, y: 300 };
    updatePersuasions(s);
    expect(s.pendingRecruit).toBeNull();
  });

  it('ほかの仲間では始まらない', () => {
    const { s } = withPersuasion();
    for (const u of players(s)) if (u.defId !== 'roran') u.pos = { x: 300, y: 310 };
    updatePersuasions(s);
    expect(s.pendingRecruit).toBeNull();
  });

  it('倒れた相手は説得されない', () => {
    const { s, foe } = withPersuasion();
    roranOf(s).pos = { x: 310, y: 300 };
    foe.hp = 0;
    updatePersuasions(s);
    expect(s.pendingRecruit).toBeNull();
    foe.hp = foe.maxHp;
    foe.retired = true;
    updatePersuasions(s);
    expect(s.pendingRecruit).toBeNull();
  });

  it('味方が MAX_PARTY 人いても説得の会話は始まる', () => {
    const { s } = withPersuasion();
    roranOf(s).pos = { x: 310, y: 300 };
    const base = players(s)[0]!;
    while (players(s).length < MAX_PARTY) s.units.push({ ...base, uid: `x${s.units.length}`, pos: { ...FAR } });
    updatePersuasions(s);
    expect(s.pendingRecruit).not.toBeNull();
  });

  it('すでに加入の会話があれば何もしない', () => {
    const { s } = withPersuasion();
    roranOf(s).pos = { x: 310, y: 300 };
    const pending = { recruit: s.stage.persuasions[0]!, pos: { x: 1, y: 2 }, foeUid: null, village: null };
    s.pendingRecruit = pending;
    updatePersuasions(s);
    expect(s.pendingRecruit).toBe(pending);
  });
});

describe('completeRecruit: レベル', () => {
  it('説得して加わった仲間は、加わったときのレベル（enemyLevel ではない）', () => {
    const { s } = withPersuasion();
    s.stage = { ...s.stage, enemyLevel: 9 };
    roranOf(s).pos = { x: 310, y: 300 };
    updatePersuasions(s);
    const joined = completeRecruit(s);
    expect(joined?.defId).toBe('ally05');
    expect(joined?.level).toBe(3);
  });
});

describe('completeRecruit: 最大 HP の倍率', () => {
  it('加わった仲間の最大 HP に reg.growth.hpScale が掛かる', () => {
    const { s } = withPersuasion();
    s.reg = { ...s.reg, growth: { ...s.reg.growth, hpScale: 3 } };
    roranOf(s).pos = { x: 310, y: 300 };
    updatePersuasions(s);
    const joined = completeRecruit(s)!;
    const expected = statsForLevel(s.reg.units.get('ally05')!, 3, 3).maxHp;
    expect(joined.maxHp).toBe(expected);
    expect(joined.hp).toBe(expected);
  });
});

describe('completeRecruit', () => {
  it('加入すると敵が消え、同じ位置に味方が現れる', () => {
    const { s, foe } = withPersuasion();
    foe.engagedWith = roranOf(s).uid;
    roranOf(s).engagedWith = foe.uid;
    roranOf(s).pos = { x: 310, y: 300 };
    const xpBefore = players(s).map((u) => u.xp);
    updatePersuasions(s);
    s.events = [];
    const joined = completeRecruit(s);
    expect(joined).not.toBeNull();
    expect(s.pendingRecruit).toBeNull();
    expect(foe.retired).toBe(true);
    expect(roranOf(s).engagedWith).toBeNull();
    expect(s.events.some((e) => e.type === 'unitDefeated')).toBe(false);
    expect(players(s).slice(0, xpBefore.length).map((u) => u.xp)).toEqual(xpBefore);
    expect(joined!.side).toBe('player');
    expect(joined!.defId).toBe('ally05');
    expect(joined!.level).toBe(3);
    expect(joined!.hp).toBe(joined!.maxHp);
    expect(joined!.pos).toEqual({ x: 300, y: 300 });
    expect(joined!.uid).toBe('p5');
    expect(s.nextPlayerUid).toBe(6);
    expect(s.units).toContain(joined);
    expect(s.joined).toContain('ally05');
  });

  it('すでに MAX_PARTY 人いれば場には加えず、joined と benchedRecruits に残す', () => {
    const { s, foe } = withPersuasion();
    roranOf(s).pos = { x: 310, y: 300 };
    updatePersuasions(s);
    const base = players(s)[0]!;
    while (players(s).length < MAX_PARTY) s.units.push({ ...base, uid: `x${s.units.length}` });
    const n = s.units.length;
    expect(completeRecruit(s)).toBeNull();
    expect(s.units.length).toBe(n);
    expect(s.pendingRecruit).toBeNull();
    expect(foe.retired).toBe(true);
    expect(s.joined).toEqual(['ally05']);
    expect(s.benchedRecruits).toEqual([{ defId: 'ally05', level: 3 }]);
  });

  it('7 人出撃・1 人倒れたあと加入しても場に出る（出撃を 7 人に絞った分の空き）', () => {
    const { s } = withPersuasion();
    roranOf(s).pos = { x: 310, y: 300 };
    updatePersuasions(s);
    const base = players(s)[0]!;
    while (players(s).length < MAX_PARTY - 1) s.units.push({ ...base, uid: `x${s.units.length}` });
    players(s)[3]!.retired = true;
    const joined = completeRecruit(s);
    expect(joined).not.toBeNull();
    expect(players(s)).toHaveLength(MAX_PARTY);
    expect(s.benchedRecruits).toEqual([]);
  });

  it('倒れた味方も場の人数に数える（下の段の枠は倒れた人も含めた 8 人）', () => {
    const { s } = withPersuasion();
    roranOf(s).pos = { x: 310, y: 300 };
    updatePersuasions(s);
    const base = players(s)[0]!;
    while (players(s).length < MAX_PARTY) s.units.push({ ...base, uid: `x${s.units.length}` });
    players(s)[3]!.retired = true;
    const n = s.units.length;
    expect(completeRecruit(s)).toBeNull();
    expect(s.units.length).toBe(n);
    expect(s.benchedRecruits).toEqual([{ defId: 'ally05', level: 3 }]);
  });

  it('場に空きがあれば benchedRecruits は空のまま', () => {
    const { s } = withPersuasion();
    roranOf(s).pos = { x: 310, y: 300 };
    updatePersuasions(s);
    completeRecruit(s);
    expect(s.benchedRecruits).toEqual([]);
  });

  it('勝利の条件を満たしても、加入の会話が先に出る', () => {
    const { s } = withPersuasion();
    roranOf(s).pos = { x: 310, y: 300 };
    s.stage = { ...s.stage, victory: { ...reachOf(s.stage), pos: { x: 310, y: 300 }, radius: 40, by: 'roran' } };
    step(s, [], 1 / 60);
    expect(s.pendingRecruit).not.toBeNull();
    expect(s.phase).toBe('battle');
    completeRecruit(s);
    step(s, [], 1 / 60);
    expect(s.phase).toBe('victory');
  });
});

describe('村の出来事の fresh と pendingRecruit.village', () => {
  const visit = (s: BattleState) => {
    placeAll(s, FAR);
    players(s)[0]!.pos = { ...NEAR };
    updateVillages(s);
  };
  const recruit = (unitId: string) => ({
    type: 'recruit' as const,
    recruit: { unitId, level: 1, talk: [{ speaker: null, lineId: null, text: 'よろしく' }] },
  });

  it('初めての talk の村は fresh が true', () => {
    const s = fresh([village({ type: 'talk' })]);
    visit(s);
    expect(s.events[0]).toMatchObject({ type: 'villageVisited', fresh: true });
  });

  it('受け取り済みの xp の村は fresh が false で text は VILLAGE_DONE_TEXT', () => {
    const t = fresh([village({ type: 'xp', amount: 1 })], [rewardKey(fresh([]).stage.id, 'v1')]);
    visit(t);
    expect(t.events[0]).toMatchObject({ type: 'villageVisited', fresh: false, text: VILLAGE_DONE_TEXT });
  });

  it('すでに仲間の recruit の村は fresh が false', () => {
    const s = fresh([{ ...village(recruit('roran')), text: 'もう 仲間だ' }]);
    visit(s);
    expect(s.events[0]).toMatchObject({ type: 'villageVisited', fresh: false });
  });

  it('recruit の村の pendingRecruit は village に村の id と訪れた仲間の defId を持つ', () => {
    const s = fresh([{ ...village(recruit('ghost')), text: null }]);
    visit(s);
    expect(s.pendingRecruit!.village).toEqual({ villageId: 'v1', visitorDefId: players(s)[0]!.defId });
  });

  it('未受領の xp の村は、本文が受け取り済みの文と同じでも fresh が true', () => {
    const s = fresh([{ ...village({ type: 'xp', amount: 1 }), text: VILLAGE_DONE_TEXT }]);
    visit(s);
    expect(s.events[0]).toMatchObject({ type: 'villageVisited', fresh: true, text: VILLAGE_DONE_TEXT });
  });
});

describe('村の経験値と xpRate', () => {
  it('xpRate 0.5 の仲間が村の経験値 2 を受けると 1 入る', () => {
    const s = fresh([village({ type: 'xp', amount: 2 })]);
    const u = players(s)[0]!;
    const units = new Map(s.reg.units);
    units.set(u.defId, { ...units.get(u.defId)!, xpRate: 0.5 });
    s.reg = { ...s.reg, units };
    placeAll(s, FAR);
    u.pos = { ...NEAR };
    const before = u.xp;
    updateVillages(s);
    expect(u.xp).toBe(before + 1);
  });
});

describe('アイテム', () => {
  const ITEM: StageItemDef = { id: 'pendant', col: 2, row: 8, talk: [], hint: [] };
  const AT = { x: 2 * 32 + 16, y: 8 * 32 + 16 };
  const withItem = (held: string[] = [], villages: VillageDef[] = []): BattleState => {
    const reg = testRegistry();
    const s0 = fresh(villages);
    const s = createBattleState(reg, { ...s0.stage, items: [ITEM] }, { units: {}, members: [], claimed: [], items: held }, 1);
    beginBattle(s);
    placeAll(s, FAR);
    return s;
  };

  it('仲間が近づくと 1 度だけ拾う', () => {
    const s = withItem();
    const u = players(s)[0]!;
    u.pos = { x: AT.x + ITEM_RANGE + 1, y: AT.y };
    updateItems(s);
    expect(s.itemsFound).toEqual([]);
    u.pos = { x: AT.x + ITEM_RANGE, y: AT.y };
    updateItems(s);
    expect(s.itemsFound).toEqual(['pendant']);
    expect(s.events).toContainEqual({ type: 'itemFound', uid: u.uid, defId: u.defId, itemId: 'pendant' });
    expect(itemsOnField(s)).toEqual([]);
    s.events = [];
    updateItems(s);
    expect(s.events).toEqual([]);
  });

  it('敵と、倒れた仲間では拾わない', () => {
    const s = withItem();
    s.units.find((x) => x.side === 'enemy')!.pos = { ...AT };
    const u = players(s)[0]!;
    u.pos = { ...AT };
    u.retired = true;
    updateItems(s);
    expect(s.itemsFound).toEqual([]);
  });

  it('前から持っている物は場に無く、拾わない', () => {
    const s = withItem(['pendant']);
    expect(itemsOnField(s)).toEqual([]);
    placeAll(s, AT);
    updateItems(s);
    expect(s.itemsFound).toEqual([]);
  });

  it('村を訪れた tick・加入の会話を待つ間は拾わず、後の tick で拾う（会話が重なって失われないように）', () => {
    const s = withItem([], [village({ type: 'talk' })]);
    players(s)[0]!.pos = { ...NEAR };
    players(s)[1]!.pos = { ...AT };
    updateVillages(s);
    updateItems(s);
    expect(s.events.map((x) => x.type)).toEqual(['villageVisited']);
    s.events = [];
    s.pendingRecruit = {} as never;
    updateItems(s);
    expect(s.itemsFound).toEqual([]);
    s.pendingRecruit = null;
    updateItems(s);
    expect(s.itemsFound).toEqual(['pendant']);
  });

  it('アイテムを拾っても、同じ種なら戦いの進みは変わらない', () => {
    const run = (items: StageItemDef[]) => {
      const reg = testRegistry();
      const s = createBattleState(reg, { ...reg.stages[0]!, items }, { units: {}, members: [], claimed: [] }, 7);
      beginBattle(s);
      for (let i = 0; i < 60 * 20; i++) step(s, [], 1 / 60);
      return { found: s.itemsFound, units: s.units.map((u) => [u.uid, u.hp, u.pos]), time: s.time };
    };
    const start = testRegistry().stages[0]!.placement.starts[0]!;
    const got = run([{ ...ITEM, col: Math.floor(start.x / 32), row: Math.floor(start.y / 32) }]);
    const none = run([]);
    expect(got.found).toEqual(['pendant']);
    expect([got.units, got.time]).toEqual([none.units, none.time]);
  });
});
