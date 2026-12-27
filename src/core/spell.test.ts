import { describe, expect, it } from 'vitest';
import { distance } from './field';
import { pickSpellPos, inSpell } from './spell';
import { step } from './sim';
import { beginBattle, createBattleState } from './state';
import { testRegistry } from './testing';
import type { Registry } from '../engine/registry';
import type { BattleState, CharProgress, PendingRecruit, SimEvent, StageDef, Unit, Vec2 } from './types';

const DT = 0.1;
const SPELL = { radius: 48, interval: 8, warn: 3, power: 20 };

/** 本物のデータに頼らないよう、ならず者に大魔法を足した写しを使い手にする */
function spellRegistry(): Registry {
  const reg = testRegistry();
  const enemies = new Map(reg.enemies);
  enemies.set('narazumono', { ...reg.enemies.get('narazumono')!, spell: { ...SPELL } });
  return { ...reg, enemies };
}

const CASTER_POS = { x: 848, y: 48 };

const STAGE: StageDef = {
  id: 'spell-teststage', order: 10, name: '大魔法テスト', cell: 32,
  mapRows: Array.from({ length: 15 }, () => '.'.repeat(30)),
  placement: { minY: 0, starts: [{ x: 16, y: 16 }] },
  roster: ['roran', 'ines', 'mist', 'gau'],
  barred: [],
  enemyLevel: 1,
  expectedLevel: 1,
  parTimes: { gold: 10, silver: 20, bronze: 30 },
  enemies: [{ defId: 'narazumono', pos: CASTER_POS, ai: { kind: 'static' } }],
  waves: [],
  joins: [],
  persuasions: [],
  villages: [], items: [],
  victory: { type: 'boss', defId: 'narazumono' },
  defeat: [{ type: 'allPlayerUnitsLost' }],
};

const LV1: Record<string, CharProgress> = {
  roran: { level: 1, xp: 0 }, ines: { level: 1, xp: 0 },
  mist: { level: 1, xp: 0 }, gau: { level: 1, xp: 0 },
};

/** 3 人が固まり（左下）、1 人（gau）が離れている。全員、使い手から遠い */
function fresh(): { s: BattleState; caster: Unit; of: (defId: string) => Unit } {
  const s = createBattleState(spellRegistry(), STAGE, { units: LV1, members: [], claimed: [] }, 7);
  beginBattle(s);
  const of = (defId: string): Unit => s.units.find((u) => u.side === 'player' && u.defId === defId)!;
  of('roran').pos = { x: 200, y: 400 };
  of('ines').pos = { x: 232, y: 400 };
  of('mist').pos = { x: 168, y: 400 };
  of('gau').pos = { x: 600, y: 400 };
  for (const u of s.units) if (u.side === 'player') { u.maxHp = 100; u.hp = 100; u.resist = 0; }
  return { s, caster: s.units.find((u) => u.side === 'enemy')!, of };
}

function run(s: BattleState, seconds: number): void {
  for (let i = 0; i < Math.round(seconds / DT); i++) step(s, [], DT);
}

/** 予告を手で置く（3 秒後に落ちる） */
function cast(s: BattleState, caster: Unit, pos: Vec2): void {
  s.spell = { casterUid: caster.uid, pos: { ...pos }, radius: SPELL.radius, power: SPELL.power, startedAt: s.time, landsAt: s.time + SPELL.warn };
  s.nextSpellAt = s.time + SPELL.interval;
}

/** 落ちた tick まで進めて、その tick の出来事を返す */
function runUntilLanded(s: BattleState): SimEvent[] {
  for (let i = 0; i < 100; i++) {
    step(s, [], DT);
    if (s.events.some((e) => e.type === 'spellLanded')) return s.events;
  }
  throw new Error('大魔法が 落ちない');
}

const hitOn = (events: SimEvent[], u: Unit): number =>
  events.reduce((n, e) => n + (e.type === 'hit' && e.targetUid === u.uid ? e.amount : 0), 0);

describe('狙い', () => {
  it('固まりの中の仲間の位置を選ぶ。人数が同じなら使い手に近い方', () => {
    const { s, of } = fresh();
    const players = s.units.filter((u) => u.side === 'player');
    // 3 人とも半径内に 3 人（または 2 人）。一番多いのは真ん中の roran
    expect(pickSpellPos(players, CASTER_POS, 48)).toEqual(of('roran').pos);
    // 1 人ずつ離す → 使い手に一番近い gau
    of('ines').pos = { x: 400, y: 400 };
    of('mist').pos = { x: 80, y: 400 };
    expect(pickSpellPos(players, CASTER_POS, 48)).toEqual(of('gau').pos);
  });

  it('倒れた仲間は数えない。生きている仲間がいなければ null', () => {
    const { s, of } = fresh();
    const players = s.units.filter((u) => u.side === 'player');
    for (const id of ['roran', 'ines', 'mist']) of(id).retired = true;
    expect(pickSpellPos(players, CASTER_POS, 48)).toEqual(of('gau').pos);
    of('gau').retired = true;
    expect(pickSpellPos(players, CASTER_POS, 48)).toBeNull();
  });

  it('中心から半径ちょうどは当たり、外は当たらない', () => {
    const c = { pos: { x: 0, y: 0 }, radius: 48 };
    expect(inSpell(c, { x: 48, y: 0 })).toBe(true);
    expect(inSpell(c, { x: 48.1, y: 0 })).toBe(false);
  });
});

describe('時刻', () => {
  it('戦闘開始から interval 秒後に予告が出て、warn 秒後に落ち、次は前の予告の interval 秒後', () => {
    const { s, caster } = fresh();
    run(s, 7.9);
    expect(s.spell).toBeNull();
    run(s, 0.3);
    const first = s.spell!;
    expect(first.casterUid).toBe(caster.uid);
    expect(first.landsAt - first.startedAt).toBeCloseTo(3);
    runUntilLanded(s);
    expect(s.spell).toBeNull();
    for (let i = 0; i < 100 && s.spell === null; i++) step(s, [], DT);
    expect(Math.abs(s.spell!.startedAt - first.startedAt - 8)).toBeLessThanOrEqual(DT + 1e-9);
  });

  it('予告を出したとき、使い手の攻撃の出来事も出る（targetPos は丸の中心）', () => {
    const { s, caster } = fresh();
    let events: SimEvent[] = [];
    for (let i = 0; i < 100 && s.spell === null; i++) { step(s, [], DT); events = s.events; }
    expect(events).toContainEqual({
      type: 'attack', uid: caster.uid, defId: caster.defId, pos: caster.pos, targetPos: s.spell!.pos,
    });
  });

  it('加わる会話で戦闘が止まっている間は、予告の時間も進まない', () => {
    const { s, caster } = fresh();
    cast(s, caster, { x: 200, y: 400 });
    s.pendingRecruit = {} as PendingRecruit;
    const spell = { ...s.spell! };
    for (let i = 0; i < 300; i++) step(s, [], DT);
    expect(s.time).toBe(0);
    expect(s.spell).toEqual(spell);
  });

  it('始め直し（beginBattle）の後は、予告も次の時刻も無い', () => {
    const { s, caster } = fresh();
    cast(s, caster, { x: 200, y: 400 });
    beginBattle(s);
    expect(s.spell).toBeNull();
    expect(s.nextSpellAt).toBeNull();
  });
});

describe('使い手の交代', () => {
  it('使い手がいなくなったら次の時刻を捨て、次の使い手は現れてから interval 秒後に予告する', () => {
    const { s, caster } = fresh();
    s.stage = { ...s.stage, victory: { type: 'survive', seconds: 999 } };
    run(s, 9);
    caster.hp = 0;
    run(s, 30);
    expect(s.nextSpellAt).toBeNull();
    s.units.push({ ...caster, uid: 'e99', hp: caster.maxHp, retired: false });
    run(s, 7.9);
    expect(s.spell).toBeNull();
    run(s, 0.3);
    expect(s.spell?.casterUid).toBe('e99');
  });
});

describe('着弾', () => {
  it('丸は動かず、外へ出た仲間は無傷、中に残った仲間と飛んでいる仲間に当たる', () => {
    const { s, caster, of } = fresh();
    cast(s, caster, { x: 200, y: 400 });
    of('ines').pos = { x: 300, y: 400 };
    of('mist').flying = true;
    const events = runUntilLanded(s);
    expect(events).toContainEqual({ type: 'spellLanded', pos: { x: 200, y: 400 }, radius: 48 });
    expect(of('ines').hp).toBe(100);
    expect(hitOn(events, of('roran'))).toBe(20);
    expect(hitOn(events, of('mist'))).toBe(20);
    expect(hitOn(events, of('gau'))).toBe(0);
  });

  it('魔法防御・結界・踏ん張るで軽くなる', () => {
    const { s, caster, of } = fresh();
    cast(s, caster, { x: 200, y: 400 });
    for (const id of ['roran', 'ines', 'mist']) of(id).resist = 5;
    of('ines').wardUntil = 100;
    of('ines').wardResist = 5;
    of('mist').funbaruUntil = 100;
    const events = runUntilLanded(s);
    expect(hitOn(events, of('roran'))).toBe(15);
    expect(hitOn(events, of('ines'))).toBe(10);
    expect(hitOn(events, of('mist'))).toBe(7);
  });

  it('予告の間に使い手が倒れたら、落ちない', () => {
    const { s, caster, of } = fresh();
    s.stage = { ...s.stage, victory: { type: 'survive', seconds: 999 } };
    cast(s, caster, { x: 200, y: 400 });
    run(s, 1);
    caster.hp = 0;
    run(s, 4);
    expect(s.spell).toBeNull();
    expect(of('roran').hp).toBe(100);
  });

  it('落ちる tick で使い手が倒れたら、落ちずに勝ちになる', () => {
    const { s, caster, of } = fresh();
    cast(s, caster, { x: 200, y: 400 });
    while (s.time + DT < s.spell!.landsAt) step(s, [], DT);
    caster.hp = 0;
    step(s, [], DT);
    expect(s.events.some((e) => e.type === 'spellLanded')).toBe(false);
    expect(of('roran').hp).toBe(100);
    expect(s.phase).toBe('victory');
  });
});

describe('近接の詰め寄りは、丸の中へ戻らない', () => {
  it('落ちるまで丸の外で待ち、落ちた後は詰め寄る', () => {
    const { s, caster, of } = fresh();
    for (const id of ['ines', 'mist', 'gau']) of(id).pos = { x: 16, y: 16 };
    const center = { x: 300, y: 240 };
    const foe: Unit = {
      ...caster, uid: 'e99', defId: 'yumihei', pos: { x: center.x + 12, y: center.y },
      ai: { ...caster.ai!, def: { kind: 'static' } }, damagedBy: [], seenDefIds: [], power: 0,
    };
    s.units.push(foe);
    const roran = of('roran');
    roran.pos = { x: center.x + 52, y: center.y };
    cast(s, caster, center);
    for (let i = 0; i < 25; i++) {
      step(s, [], DT);
      expect(distance(roran.pos, center)).toBeGreaterThan(48);
    }
    runUntilLanded(s);
    run(s, 0.5);
    expect(distance(roran.pos, center)).toBeLessThan(48);
  });
});
