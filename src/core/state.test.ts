import { describe, expect, it } from 'vitest';
import { MAX_PARTY } from './constants';
import { cellIndexAt } from './field';
import { fieldToStatic } from './fields';
import { newSave } from '../save/save';
import { beginBattle, canPlaceAt, createBattleState, freeStartSpot, makeEnemyUnit, makeUnit, placeUnit, rebuildForSortie, startPositions, statsForLevel, windupOf } from './state';
import { initialSortie } from './sortie';
import { testRegistry } from './testing';
import type { Registry } from '../engine/registry';
import type { StageDef } from '../engine/schema/stage';
import type { BattleState, CharProgress } from './types';

function fresh(): { reg: Registry; stage: StageDef; state: BattleState } {
  const reg = testRegistry();
  const stage = reg.stages[0]!;
  const progress: Record<string, CharProgress> = {};
  for (const id of reg.units.keys()) progress[id] = { level: 1, xp: 0 };
  return { reg, stage, state: createBattleState(reg, stage, { units: progress, members: [], claimed: [] }, 1) };
}

function unitOf(s: BattleState, defId: string) {
  const u = s.units.find((x) => x.defId === defId && x.side === 'player');
  if (!u) throw new Error(`いない: ${defId}`);
  return u;
}

describe('statsForLevel', () => {
  it('能力は 初めの値 + floor(伸び × (レベル − 1)) + ごほうび', () => {
    const base = testRegistry().units.get('roran')!;
    const def = {
      ...base, maxHp: 30, power: 6, guard: 5, resist: 2, speed: 60,
      growth: { maxHp: 2.5, power: 0.5, guard: 0.4, resist: 0, speed: 0 },
    };
    expect(statsForLevel(def, 1, 1)).toEqual({ maxHp: 30, power: 6, guard: 5, resist: 2, speed: 60 });
    expect(statsForLevel(def, 11, 1, { maxHp: 0, power: 1, guard: 0, resist: 0, speed: 0 }))
      .toEqual({ maxHp: 55, power: 12, guard: 9, resist: 2, speed: 60 });
  });

  it('伸び 1.16 でレベル 26 は +29（浮動小数点の誤差で 1 つ下がらない）', () => {
    const base = testRegistry().units.get('roran')!;
    const def = { ...base, maxHp: 10, growth: { maxHp: 1.16, power: 0, guard: 0, resist: 0, speed: 0 } };
    expect(statsForLevel(def, 26, 1).maxHp).toBe(39);
  });

  it('最大 HP は floor(hpScale × (初めの値 + 伸び × (レベル − 1))) + ごほうび。ほかの能力には掛けない', () => {
    const base = testRegistry().units.get('roran')!;
    const def = {
      ...base, maxHp: 30, power: 6, guard: 5, resist: 2, speed: 60,
      growth: { maxHp: 2.5, power: 0.5, guard: 0.4, resist: 0, speed: 0 },
    };
    expect(statsForLevel(def, 11, 2, { maxHp: 3, power: 1, guard: 0, resist: 0, speed: 0 }))
      .toEqual({ maxHp: 113, power: 12, guard: 9, resist: 2, speed: 60 });
  });

  it('hpScale 1.5・伸び 1.16・レベル 26 は 75（浮動小数点の誤差で 1 つ下がらない）', () => {
    const base = testRegistry().units.get('roran')!;
    const def = { ...base, maxHp: 21, growth: { maxHp: 1.16, power: 0, guard: 0, resist: 0, speed: 0 } };
    expect(statsForLevel(def, 26, 1.5).maxHp).toBe(75);
  });

  it('伸びが 0 の能力はレベルで上がらない', () => {
    const base = testRegistry().units.get('mist')!;
    const def = { ...base, resist: 7, growth: { maxHp: 1, power: 1, guard: 0, resist: 0, speed: 0 } };
    expect(statsForLevel(def, 1, 1).resist).toBe(7);
    expect(statsForLevel(def, 30, 1).resist).toBe(7);
  });

  it('レベル 1 未満でも初めの値（レベル 0 以下を渡しても下回らない）', () => {
    const base = testRegistry().units.get('roran')!;
    expect(statsForLevel(base, 0, 1).maxHp).toBe(base.maxHp);
  });

  it('上乗せが能力値に入る', () => {
    const reg = testRegistry();
    const def = reg.units.get('roran')!;
    const s = statsForLevel(def, 1, 1, { maxHp: 3, power: 1, guard: 2, speed: 5, resist: 4 });
    expect(s).toEqual({
      maxHp: def.maxHp + 3, power: def.power + 1, guard: def.guard + 2, speed: def.speed + 5, resist: def.resist + 4,
    });
  });

  it('レベル 1 は初めの値どおり', () => {
    const def = testRegistry().units.get('roran')!;
    expect(statsForLevel(def, 1, 1)).toEqual({
      maxHp: def.maxHp, power: def.power, guard: def.guard, speed: def.speed, resist: def.resist,
    });
  });

  it('makeUnit は魔法防御に上乗せを足す', () => {
    const reg = testRegistry();
    const u = makeUnit({
      uid: 'p1', def: reg.units.get('mist')!, side: 'player', controller: 'player', pos: { x: 0, y: 0 },
      level: 1, xp: 0, bonus: { maxHp: 0, power: 0, guard: 0, speed: 0, resist: 2 }, ai: null, hpScale: 1,
    });
    expect(u.resist).toBe(9);
  });
});

describe('createBattleState: ステージからの はいち', () => {
  it('ステージの roster ぶんだけ 味方を つくる', () => {
    const { stage, state } = fresh();
    const playerDefIds = state.units.filter((u) => u.side === 'player').map((u) => u.defId);
    expect(playerDefIds).toEqual(stage.roster);
  });

  it('味方を placement.starts の座標に置く', () => {
    const { stage, state } = fresh();
    const players = state.units.filter((u) => u.side === 'player');
    players.forEach((u, i) => {
      expect(u.pos).toEqual(stage.placement.starts[i % stage.placement.starts.length]);
    });
  });

  it('敵を ステージ定義の ざひょうに はいちずみで つくる', () => {
    const { stage, state } = fresh();
    const enemies = state.units.filter((u) => u.side === 'enemy');
    expect(enemies.length).toBe(stage.enemies.length);
    expect(enemies[0]!.pos).toEqual(stage.enemies[0]!.pos);
    expect(enemies[0]!.defId).toBe(stage.enemies[0]!.defId);
  });

  it('敵は それぞれの ai ていぎを もつ', () => {
    const { stage, state } = fresh();
    const enemies = state.units.filter((u) => u.side === 'enemy');
    expect(enemies[0]!.ai!.def).toEqual(stage.enemies[0]!.ai);
  });

  it('uid は かぶらない', () => {
    const { state } = fresh();
    expect(new Set(state.units.map((u) => u.uid)).size).toBe(state.units.length);
  });

  it('はじめは placement フェーズ', () => {
    const { state } = fresh();
    expect(state.phase).toBe('placement');
  });


  it('レベルが反映される', () => {
    const reg = testRegistry();
    const stage = reg.stages[0]!;
    const progress: Record<string, CharProgress> = { roran: { level: 3, xp: 0 } };
    for (const id of reg.units.keys()) progress[id] ??= { level: 1, xp: 0 };
    const state = createBattleState(reg, stage, { units: progress, members: [], claimed: [] }, 1);
    const roran = unitOf(state, 'roran');
    const expected = statsForLevel(reg.units.get('roran')!, 3, reg.growth.hpScale);
    expect(roran.maxHp).toBe(expected.maxHp);
    expect(roran.hp).toBe(expected.maxHp);
    expect(roran.power).toBe(expected.power);
  });

  it('フィールドキャッシュは からで しょきかされる', () => {
    const { state } = fresh();
    expect(state.fields.byUnit.size).toBe(0);
    expect(state.fields.static.size).toBe(0);
  });

  it('味方の初期配置地点への フローフィールドを キャッシュから ひける', () => {
    const { stage, state } = fresh();
    const goal = stage.placement.starts[0]!;
    const idx = cellIndexAt(state.grid, goal);
    const field = fieldToStatic(state.fields, state.grid, goal);
    expect(field.dist[idx]).toBe(0);
  });
});

describe('canPlaceAt', () => {
  it('境界の線より下なら置ける', () => {
    const { stage, state } = fresh();
    expect(canPlaceAt(stage, state.grid, { x: 240, y: stage.placement.minY })).toBe(true);
  });

  it('境界の線より上は置けない', () => {
    const { stage, state } = fresh();
    expect(canPlaceAt(stage, state.grid, { x: 240, y: stage.placement.minY - 1 })).toBe(false);
  });

  it('歩けないマスは置けない', () => {
    const { stage, state } = fresh();
    expect(canPlaceAt(stage, state.grid, { x: 0, y: 0 })).toBe(false);
  });

  it('通れないマスの脇で、足元の箱がかかる位置には置けない', () => {
    // stage1 の 18行目・13列目（x:416-448, y:576-608）が木。x=413 は箱の右端 419 が木にかかる
    const { stage, state } = fresh();
    expect(canPlaceAt(stage, state.grid, { x: 410, y: 592 })).toBe(true);
    expect(canPlaceAt(stage, state.grid, { x: 413, y: 592 })).toBe(false);
  });
});

describe('placeUnit', () => {
  it('境界の線より下なら置ける', () => {
    const { stage, state } = fresh();
    const dest = { x: 400, y: stage.placement.minY + 32 };
    const uid = unitOf(state, 'roran').uid;
    expect(placeUnit(state, uid, dest)).toBe(true);
    expect(unitOf(state, 'roran').pos).toEqual(dest);
  });

  it('境界の線より上には置けない', () => {
    const { stage, state } = fresh();
    const uid = unitOf(state, 'roran').uid;
    const before = { ...unitOf(state, 'roran').pos };
    expect(placeUnit(state, uid, { x: 240, y: stage.placement.minY - 32 })).toBe(false);
    expect(unitOf(state, 'roran').pos).toEqual(before);
  });

  it('歩けないマスには置けない', () => {
    const { state } = fresh();
    const uid = unitOf(state, 'roran').uid;
    expect(placeUnit(state, uid, { x: 0, y: 0 })).toBe(false);
  });

  it('知らない uid なら false', () => {
    const { state } = fresh();
    expect(placeUnit(state, 'yuurei', { x: 112, y: 600 })).toBe(false);
  });
});

describe('beginBattle', () => {
  it('battle フェーズに する', () => {
    const { state } = fresh();
    beginBattle(state);
    expect(state.phase).toBe('battle');
  });

  it('じかんと クールダウンを リセットする', () => {
    const { state } = fresh();
    state.time = 99;
    unitOf(state, state.stage.roster[0]!).attackCooldown = 5;
    beginBattle(state);
    expect(state.time).toBe(0);
    expect(unitOf(state, state.stage.roster[0]!).attackCooldown).toBe(0);
  });

  it('敵は そのまま のこる（ウェーブごとに わきなおさない）', () => {
    const { stage, state } = fresh();
    beginBattle(state);
    expect(state.units.filter((u) => u.side === 'enemy').length).toBe(stage.enemies.length);
  });
});

describe('windupOf', () => {
  it('シートの attack から、最後のコマが出るまでの秒数を出す', () => {
    const def = testRegistry().units.get('roran')!;
    const a = def.sprites.map!.attack;
    expect(windupOf(def)).toBeCloseTo((a.frames - 1) / a.fps, 10);
  });

  it('シートが無ければ 0（即時）', () => {
    const def = { ...testRegistry().units.get('roran')!, sprites: { role: null, face: null, faceSmall: null, map: null } };
    expect(windupOf(def)).toBe(0);
  });
});

describe('敵のレベル（ステージの enemyLevel）', () => {
  const reg = testRegistry();
  const progress = () => newSave(reg);

  it('makeEnemyUnit は渡されたレベルの能力で出す', () => {
    const def = reg.enemies.get('narazumono')!;
    const u = makeEnemyUnit(reg, 'e1', 'narazumono', { x: 0, y: 0 }, { kind: 'aggressive' }, 5);
    expect(u.level).toBe(5);
    expect(u.maxHp).toBe(statsForLevel(def, 5, reg.growth.hpScale).maxHp);
    expect(u.power).toBe(statsForLevel(def, 5, reg.growth.hpScale).power);
  });

  it('配置の敵は enemyLevel で出る', () => {
    const stage = { ...reg.stages.find((s) => s.enemies.length > 0)!, enemyLevel: 5 };
    const s = createBattleState(reg, stage, progress(), 1);
    const foes = s.units.filter((u) => u.side === 'enemy');
    expect(foes.length).toBeGreaterThan(0);
    for (const f of foes) {
      expect(f.level).toBe(5);
      expect(f.maxHp).toBe(statsForLevel(reg.enemies.get(f.defId)!, 5, reg.growth.hpScale).maxHp);
    }
  });

  it('説得の相手も enemyLevel で出る', () => {
    const stage = { ...reg.stages.find((s) => s.persuasions.length > 0)!, enemyLevel: 7 };
    const s = createBattleState(reg, stage, progress(), 1);
    const foe = s.units.find((u) => u.side === 'enemy' && u.persuasion !== null)!;
    expect(foe.level).toBe(7);
  });
});

describe('hpScale が場のユニットに届く', () => {
  it('createBattleState の味方と敵の最大 HP に reg.growth.hpScale が掛かる', () => {
    const reg = testRegistry();
    const plain = { ...reg, growth: { ...reg.growth, hpScale: 1 } };
    const scaled = { ...reg, growth: { ...reg.growth, hpScale: 2 } };
    const stage = { ...reg.stages.find((s) => s.enemies.length > 0)!, enemyLevel: 3 };
    const save = newSave(reg);
    const s1 = createBattleState(plain, stage, save, 1);
    const s2 = createBattleState(scaled, stage, save, 1);
    expect(s2.units.length).toBe(s1.units.length);
    for (const u of s2.units) {
      const def = reg.units.get(u.defId) ?? reg.enemies.get(u.defId)!;
      expect(u.maxHp).toBe(statsForLevel(def, u.level, 2, u.statBonus).maxHp);
      expect(u.hp).toBe(u.maxHp);
      expect(u.maxHp).toBeGreaterThan(s1.units.find((v) => v.uid === u.uid)!.maxHp);
    }
  });
});

describe('makeUnit: kindId', () => {
  const base = { side: 'enemy', controller: 'ai', pos: { x: 0, y: 0 }, level: 1, xp: 0, ai: null, hpScale: 1 } as const;

  it('makeUnit は敵の kind を kindId に入れる', () => {
    const reg = testRegistry();
    const def = { ...reg.enemies.get('narazumono')!, id: 'narazumono-2', kind: 'narazumono' };
    const u = makeUnit({ ...base, uid: 'e1', def });
    expect(u.kindId).toBe('narazumono');
    expect(u.defId).toBe('narazumono-2');
  });

  it('makeUnit は kind が無ければ id を kindId に入れる', () => {
    const reg = testRegistry();
    const enemy = makeUnit({ ...base, uid: 'e1', def: reg.enemies.get('garum')! });
    expect(enemy.kindId).toBe('garum');
    const ally = makeUnit({
      ...base, side: 'player', controller: 'player', uid: 'p1', def: reg.units.get('roran')!,
    });
    expect(ally.kindId).toBe('roran');
  });
});

describe('出撃メンバーと開始位置', () => {
  const base = testRegistry();
  // roster に足して MAX_PARTY を 2 人超えるだけの仲間 id（MAX_PARTY・roster の人数に依存しない）
  const ALL_IDS = Array.from({ length: MAX_PARTY + 2 }, (_, i) => `ally${String(i + 5).padStart(2, '0')}`);
  const NEW_IDS = ALL_IDS.slice(0, 4);
  const talk = [{ speaker: 'roran', text: 'よろしく' }] as unknown as StageDef['joins'][number]['talk'];
  const recruitOf = (unitId: string) => ({ unitId, level: 2, talk });
  /** 新しい 4 人を足した登録簿。4 人は stage[0] の joins に書かれているので「加入しうる仲間」になる */
  function reg8() {
    const units = new Map(base.units);
    for (const id of ALL_IDS) units.set(id, { ...base.units.get('roran')!, id });
    const stage = { ...base.stages[0]!, joins: ALL_IDS.map(recruitOf) };
    const reg: Registry = { ...base, units, stages: [stage, ...base.stages.slice(1)] };
    return { reg, stage };
  }
  const party = (members: string[]) => ({ units: {}, members, claimed: [] as string[] });
  const players = (s: BattleState) => s.units.filter((u) => u.side === 'player');

  it('加わった仲間が roster の後ろに並ぶ', () => {
    const { reg, stage } = reg8();
    const s = createBattleState(reg, { ...stage, joins: [] }, party(['ally05']), 1);
    expect(players(s).map((u) => u.defId)).toEqual([...stage.roster, 'ally05']);
    expect(s.joined).toEqual([]);
  });

  it('開始時の加入は加入済みなら入らない', () => {
    const { reg, stage } = reg8();
    const s = createBattleState(reg, { ...stage, joins: [recruitOf('ally05'), recruitOf('ally06')] }, party(['ally05']), 1);
    expect(players(s).map((u) => u.defId)).toEqual([...stage.roster, 'ally05', 'ally06']);
    expect(s.joined).toEqual(['ally06']);
    expect(players(s).find((u) => u.defId === 'ally06')!.level).toBe(2);
  });

  it('出撃は 8 人まで', () => {
    const { reg, stage } = reg8();
    // roster の上に members が MAX_PARTY 人超えるほどいる。超えた分は出撃しない
    const room = ALL_IDS.slice(0, MAX_PARTY - stage.roster.length);
    const s = createBattleState(reg, { ...stage, joins: [] }, party(ALL_IDS), 1);
    expect(players(s).map((u) => u.defId)).toEqual([...stage.roster, ...room]);
    expect(players(s)).toHaveLength(MAX_PARTY);
  });

  it('説得のあるステージは出撃が 7 人まで（8 人 members でも）', () => {
    const { reg, stage } = reg8();
    const persuasion = base.stages.find((s) => s.persuasions.length > 0)!.persuasions[0]!;
    const s = createBattleState(reg, { ...stage, joins: [], persuasions: [persuasion] }, party(ALL_IDS), 1);
    expect(players(s)).toHaveLength(MAX_PARTY - 1);
  });

  it('場が 8 人で埋まっていても、開始時の加入は場に出て joined に入る。はみ出るのは members の最後', () => {
    const { reg, stage } = reg8();
    const room = ALL_IDS.slice(0, MAX_PARTY - stage.roster.length);
    const extra = ALL_IDS[ALL_IDS.length - 1]!;
    const s = createBattleState(reg, { ...stage, joins: [recruitOf(extra)] }, party(room), 1);
    const ids = players(s).map((u) => u.defId);
    expect(players(s)).toHaveLength(MAX_PARTY);
    expect(ids).toContain(extra);
    expect(ids).not.toContain(room[room.length - 1]);
    expect(ids.slice(0, stage.roster.length)).toEqual(stage.roster);
    expect(s.joined).toEqual([extra]);
  });

  it('開始時の加入は、場に出られなくても joined に入る', () => {
    const { reg, stage } = reg8();
    // roster 4 人 + joins 9 人（場は 8 人）
    const many = ALL_IDS.slice(0, MAX_PARTY + 1);
    const s = createBattleState(reg, { ...stage, joins: many.map(recruitOf) }, party([]), 1);
    expect(players(s)).toHaveLength(MAX_PARTY);
    expect(s.joined).toEqual(many);
    // 場に出られなかった 1 人は、加わったときのレベルを benchedRecruits に残す
    const onField = new Set(players(s).map((u) => u.defId));
    const off = many.filter((id) => !onField.has(id));
    // 外せない仲間（stage[0] ではロラン）が先に 1 枠を取るので、場に出られなかったのは 2 人
    expect(off).toHaveLength(2);
    expect(s.benchedRecruits).toEqual(off.map((defId) => ({ defId, level: 2 })));
  });

  it('開始位置: starts が足りないと近いマスで補い、補えなければ starts を繰り返す', () => {
    const { stage, state } = fresh();
    const n = stage.placement.starts.length;
    const pos = startPositions(stage, state.grid, n + 2);
    expect(pos.slice(0, n)).toEqual(stage.placement.starts);
    expect(pos).toHaveLength(n + 2);
    const none = startPositions({ ...stage, placement: { ...stage.placement, minY: 99999 } }, state.grid, n + 1);
    expect(none[n]).toEqual(stage.placement.starts[0]);
  });

  it('加入済みの説得の相手は出てこない', () => {
    const { reg, stage } = reg8();
    const foeId = stage.enemies[0]!.defId;
    const pers = { ...recruitOf('ally05'), foeId, pos: stage.enemies[0]!.pos, ai: stage.enemies[0]!.ai, persuader: 'roran' };
    const before = stage.enemies.length;
    const s = createBattleState(reg, { ...stage, joins: [], persuasions: [pers] }, party([]), 1);
    const foes = s.units.filter((u) => u.side === 'enemy');
    expect(foes).toHaveLength(before + 1);
    expect(foes.filter((u) => u.persuasion === 0)).toHaveLength(1);
    const s2 = createBattleState(reg, { ...stage, joins: [], persuasions: [pers] }, party(['ally05']), 1);
    expect(s2.units.filter((u) => u.side === 'enemy')).toHaveLength(before);
  });

  it('開始位置が重ならない', () => {
    const { reg, stage } = reg8();
    const s = createBattleState(reg, stage, party(NEW_IDS), 1);
    const ps = players(s);
    expect(ps).toHaveLength(8);
    for (const u of ps) expect(canPlaceAt(s.stage, s.grid, u.pos)).toBe(true);
    for (let i = 0; i < ps.length; i++) {
      for (let j = i + 1; j < ps.length; j++) {
        expect(Math.hypot(ps[i]!.pos.x - ps[j]!.pos.x, ps[i]!.pos.y - ps[j]!.pos.y)).toBeGreaterThanOrEqual(24);
      }
    }
  });

  it('新しい状態の項目が初期化される', () => {
    const s = createBattleState(base, base.stages[0]!, { units: {}, members: [], claimed: ['x'] }, 1);
    expect(s.joined).toEqual([]);
    expect(s.claimed).toEqual([]);
    expect(s.visited).toEqual([]);
    expect(s.pendingRecruit).toBeNull();
    expect(s.nextPlayerUid).toBe(s.units.filter((u) => u.side === 'player').length + 1);
    expect(s.claimedBefore.has('x')).toBe(true);
  });
});

describe('出撃の一覧を渡した戦いの状態', () => {
  const reg = testRegistry();
  const stage8 = reg.stages.find((s) => s.id === 'stage8')!;
  const M9 = ['ally05', 'ally07', 'ally09', 'ally12', 'ally10', 'ally06', 'ally11', 'ally16'];
  const party = () => ({ units: {}, members: M9, claimed: [] as string[] });
  const players = (s: BattleState) => s.units.filter((u) => u.side === 'player');
  const playerDefIds = (s: BattleState) => players(s).map((u) => u.defId);
  const posOf = (s: BattleState, defId: string) => players(s).find((u) => u.defId === defId)!.pos;
  const minPairDistance = (us: BattleState['units']): number => {
    let m = Infinity;
    for (let i = 0; i < us.length; i++) {
      for (let j = i + 1; j < us.length; j++) {
        m = Math.min(m, Math.hypot(us[i]!.pos.x - us[j]!.pos.x, us[i]!.pos.y - us[j]!.pos.y));
      }
    }
    return m;
  };

  it('出撃の一覧を渡すと、その仲間だけが候補の並びで場に出る', () => {
    const s = createBattleState(reg, stage8, party(), 1,
      ['ally16', 'roran', 'ally12', 'ines', 'ally06', 'ally11', 'ally10']);
    expect(playerDefIds(s)).toEqual(['roran', 'ines', 'ally12', 'ally10', 'ally06', 'ally11', 'ally16']);
  });
  it('一覧の 8 人目以降（説得のあるステージの上限 7 人を超えた分）・候補にいない ID は場に出ない', () => {
    const s = createBattleState(reg, stage8, party(), 1,
      ['roran', 'ines', 'mist', 'gau', 'ally05', 'ally07', 'ally09', 'ally12', 'ally10', 'ally06', 'ghost']);
    expect(playerDefIds(s)).toEqual(['roran', 'ines', 'mist', 'gau', 'ally05', 'ally07', 'ally09']);
  });
  it('一覧を渡さないときは今の自動の 7 人', () => {
    expect(playerDefIds(createBattleState(reg, stage8, party(), 1)))
      .toEqual(initialSortie(reg, stage8, M9, []));
  });
  it('開始時の加入を外しても加入の記録は残る', () => {
    const s = createBattleState(reg, stage8, party(), 1,
      ['roran', 'ines', 'mist', 'gau', 'ally05', 'ally07', 'ally09', 'ally12']);
    expect(s.joined).toContain('ally14');
    expect(s.benchedRecruits).toEqual([{ defId: 'ally14', level: stage8.joins[0]!.level }]);
  });
  it('membersBefore に加入済みの仲間が入る', () => {
    expect(createBattleState(reg, stage8, party(), 1).membersBefore.has('ally11')).toBe(true);
  });
  it('残した仲間は置いた場所のまま、入れた仲間は空いた開始位置に重ならずに出る', () => {
    const first = createBattleState(reg, stage8, party(), 1);
    // 配置できる位置として、最初の状態のロランとイネスの位置を入れ替える
    const kept = new Map([['roran', { ...posOf(first, 'ines') }], ['ines', { ...posOf(first, 'roran') }]]);
    const chosen = initialSortie(reg, stage8, M9, ['ally12', 'ally10']);
    const s = rebuildForSortie(reg, stage8, party(), 1, chosen, kept);
    expect(posOf(s, 'roran')).toEqual(kept.get('roran'));
    expect(posOf(s, 'ines')).toEqual(kept.get('ines'));
    for (const u of players(s)) expect(canPlaceAt(s.stage, s.grid, u.pos)).toBe(true);
    expect(minPairDistance(players(s))).toBeGreaterThanOrEqual(32);
  });
});

describe('freeStartSpot', () => {
  const reg = testRegistry();
  const stage8 = reg.stages.find((s) => s.id === 'stage8')!;
  const grid = createBattleState(reg, stage8, { units: {}, members: [], claimed: [] }, 1).grid;

  it('開始位置の先頭 16 か所がすべて塞がれていても、空いている位置を探す', () => {
    const placed = startPositions(stage8, grid, MAX_PARTY * 2);
    const spot = freeStartSpot(stage8, grid, placed);
    expect(spot).not.toBeNull();
    expect(canPlaceAt(stage8, grid, spot!)).toBe(true);
    for (const p of placed) expect(Math.hypot(p.x - spot!.x, p.y - spot!.y)).toBeGreaterThanOrEqual(32);
  });
  it('何も置かれていなければ、最初の開始位置を返す', () => {
    expect(freeStartSpot(stage8, grid, [])).toEqual(stage8.placement.starts[0]);
  });
});

describe('回復専門の仲間 ally16 とオルトの入れ替え', () => {
  const reg = testRegistry();

  it('ステージ 2 を始めると ally05 と ally16 が加わり、ally16 は heal・手当て・xpRate 1（工程 5 で 0.5 から上げた）', () => {
    const stage = reg.stages.find((s) => s.id === 'stage2')!;
    const s = createBattleState(reg, stage, { units: {}, members: [], claimed: [] }, 1);
    expect(s.joined).toEqual(['ally05', 'ally16']);
    const healer = s.units.find((u) => u.side === 'player' && u.defId === 'ally16')!;
    expect(healer.attack).toBe('heal');
    expect(healer.skillId).toBe('teate');
    const rate = reg.units.get('ally16')!.xpRate!;
    expect(rate).toBeGreaterThan(0);
    expect(rate).toBe(1);
    const levelOf = (id: string) => stage.joins.find((j) => j.unitId === id)!.level;
    expect(healer.level).toBe(levelOf('ally16'));
    expect(levelOf('ally16')).toBe(levelOf('ally05'));
  });

  it('オルト（ally13）は仲間にいない。ステージ 7 の加入は ally11 だけ', () => {
    expect(reg.units.has('ally13')).toBe(false);
    expect(reg.stages.find((s) => s.id === 'stage7')!.joins.map((j) => j.unitId)).toEqual(['ally11']);
  });
});

describe('createBattleState: ガルムの加入（ステージ 11）', () => {
  it('すでに仲間なら 2 人にならず、レベルも加わるときの値へ戻らない', () => {
    const reg = testRegistry();
    const stage = reg.stages.find((s) => s.id === 'stage11')!;
    const party = { units: { ally17: { level: 40, xp: 0 } }, members: ['ally17'], claimed: [] };
    const state = createBattleState(reg, stage, party, 1);
    const garum = state.units.filter((u) => u.side === 'player' && u.defId === 'ally17');
    expect(garum).toHaveLength(1);
    expect(garum[0]!.level).toBe(40);
  });
});
