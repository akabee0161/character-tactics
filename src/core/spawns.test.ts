import { describe, expect, it } from 'vitest';
import { dueWaves, spawnPos, upcomingWarnings } from './spawns';
import { SPAWN_CLEAR_DIST } from './constants';
import { distance, isWalkableAt } from './field';
import { beginBattle, createBattleState } from './state';
import { testRegistry } from './testing';
import type { BattleState, CharProgress, StageDef } from './types';
import type { WaveDef } from '../engine/schema/stage-rules';

const wave = (at: number): WaveDef => ({ at, enemies: [{ defId: 'narazumono', pos: { x: 0, y: 0 } }] });

describe('dueWaves', () => {
  const waves = [wave(5), wave(10)];

  it('at より前は出さない', () => {
    expect(dueWaves(waves, 0, 4.99)).toEqual([]);
  });

  it('at ちょうどで出す', () => {
    expect(dueWaves(waves, 0, 5)).toEqual([0]);
  });

  it('時刻が飛んでいたら、出ていない波を昇順にすべて返す', () => {
    expect(dueWaves(waves, 0, 12)).toEqual([0, 1]);
  });

  it('出し終えた波は返さない', () => {
    expect(dueWaves(waves, 1, 12)).toEqual([1]);
    expect(dueWaves(waves, 2, 99)).toEqual([]);
  });

  it('波が無ければ空', () => {
    expect(dueWaves([], 0, 9999)).toEqual([]);
  });
});

describe('spawnPos（波の出る場所に味方がいるとき）', () => {
  const STAGE: StageDef = {
    id: 'spawnpos', order: 10, name: 'テスト', cell: 32,
    mapRows: ['..........', '..........', '..........'],
    placement: { minY: 0, starts: [{ x: 16, y: 16 }] },
    roster: ['roran', 'ines', 'mist', 'gau'],
    barred: [],
    enemyLevel: 1, expectedLevel: 1,
    parTimes: { gold: 10, silver: 20, bronze: 30 },
    enemies: [], waves: [], joins: [], persuasions: [], villages: [], items: [],
    victory: { type: 'reach', pos: { x: 304, y: 16 }, radius: 40, by: 'any' },
    defeat: [{ type: 'unitLost', defIds: ['roran'] }],
  };
  const LV1: Record<string, CharProgress> = {
    roran: { level: 1, xp: 0 }, ines: { level: 1, xp: 0 },
    mist: { level: 1, xp: 0 }, gau: { level: 1, xp: 0 },
  };
  /** 全員を左上の隅に寄せた戦闘の状態。spawnPos の対象 pos (304, 80) の周りは空 */
  function fresh(): BattleState {
    const state = createBattleState(testRegistry(), STAGE, { units: LV1, members: [], claimed: [] }, 1);
    beginBattle(state);
    for (const u of state.units) u.pos = { x: 16, y: 16 };
    return state;
  }
  const POS = { x: 304, y: 80 };
  const clearOfAll = (state: BattleState, p: { x: number; y: number }) =>
    state.units.filter((u) => !u.retired && u.hp > 0).every((u) => distance(u.pos, p) > SPAWN_CLEAR_DIST);

  it('SPAWN_CLEAR_DIST は近接の間合い（24）と同じ', () => {
    expect(SPAWN_CLEAR_DIST).toBe(24);
  });

  it('生きているユニットが SPAWN_CLEAR_DIST 以内にいなければ pos のまま', () => {
    expect(spawnPos(fresh(), POS)).toEqual(POS);
  });

  it('味方が pos に立っていれば、どのユニットからも離れた歩けるマスの中心のうち pos に最も近いものを返す', () => {
    const state = fresh();
    state.units[0]!.pos = { ...POS };
    const out = spawnPos(state, POS);
    expect(isWalkableAt(state.grid, out)).toBe(true);
    expect(clearOfAll(state, out)).toBe(true);
    expect(distance(out, POS)).toBe(32); // 隣のマスの中心（同じマスは 0 で近すぎる）
    expect(out.x % 32).toBe(16);
    expect(out.y % 32).toBe(16);
  });

  it('歩けないマスは返さない（上が壁なら、左のマス）', () => {
    const state = fresh();
    state.units[0]!.pos = { ...POS };
    const g = state.grid;
    // POS のマスは (9, 2)。右と下はマップの外。上 (9, 1) を壁にすると、残る隣は左 (8, 2)
    g.walkable[1 * g.cols + 9] = false;
    const out = spawnPos(state, POS);
    expect(out).toEqual({ x: 272, y: 80 });
    expect(isWalkableAt(g, out)).toBe(true);
  });

  it('空いたマスが見つからなければ pos のまま', () => {
    const state = fresh();
    state.units[0]!.pos = { ...POS };
    const g = state.grid;
    g.walkable[1 * g.cols + 9] = false;
    g.walkable[2 * g.cols + 8] = false;
    expect(spawnPos(state, POS)).toEqual(POS);
  });

  it('同じ波で先に出た敵もユニットに数える（同じ場所の 2 体目は重ならない）', () => {
    const state = fresh();
    const first = spawnPos(state, POS);
    state.units[0]!.pos = { ...first }; // 先に出た敵のかわり（pos に立たせる）
    const second = spawnPos(state, first);
    expect(distance(second, first)).toBeGreaterThan(24);
  });

  it('倒れた（retired）ユニットは数えない', () => {
    const state = fresh();
    state.units[0]!.pos = { ...POS };
    state.units[0]!.retired = true;
    expect(spawnPos(state, POS)).toEqual(POS);
  });
});

describe('upcomingWarnings', () => {
  const stage = {
    waves: [
      { at: 20, enemies: [{ defId: 'narazumono', pos: { x: 48, y: 304 } }, { defId: 'yumihei', pos: { x: 464, y: 304 } }] },
    ],
  } as unknown as StageDef;

  it('波の WAVE_WARN_SECONDS 秒前より前は出さない', () => {
    expect(upcomingWarnings(stage, 0, 16.9)).toEqual([]);
  });

  it('警告の始まり（at − 3）で、波の全部の敵と場所を残り秒つきで返す', () => {
    const w = upcomingWarnings(stage, 0, 17);
    expect(w).toEqual([
      { defId: 'narazumono', pos: { x: 48, y: 304 }, secondsLeft: 3 },
      { defId: 'yumihei', pos: { x: 464, y: 304 }, secondsLeft: 3 },
    ]);
    expect(upcomingWarnings(stage, 0, 19.5).map((x) => x.secondsLeft)).toEqual([0.5, 0.5]);
  });

  it('出た後（spawned 1）と、at に達した後は出さない', () => {
    expect(upcomingWarnings(stage, 1, 19)).toEqual([]);
    expect(upcomingWarnings(stage, 0, 20)).toEqual([]);
  });

  it('警告の秒数を引数で変えられる', () => {
    expect(upcomingWarnings(stage, 0, 14, 8)).toHaveLength(2);
  });
});
