import { describe, expect, it } from 'vitest';
import { newSave } from '../save/save';
import {
  BATTLE_DT, BATTLE_TIME_LIMIT, HUMAN_LAG, NO_LAG, botCommands, runBattle,
  escapePoint, goalSafeDest, pinchedCount, routeAvoidingGoal, walkableSafeDest,
} from './bot';
import { cellCenter, cellIndexAt, distanceToSegment, isWalkableAt, makeGrid } from '../core/field';
import { step } from '../core/sim';
import { canUseSkill } from '../core/skills';
import { beginBattle, createBattleState } from '../core/state';
import type { BattleState, PendingSpell, StageDef, Unit, Vec2 } from '../core/types';
import { reachOf, testRegistry } from '../core/testing';

const reg = testRegistry();
// ボットの仕組み（編成・説得・加入・時間切れ）を確かめるテストは、倍率を見ない。
// 実アセットの倍率（戦闘が長い）で回すと遅いので、最大 HP の倍率 1 の登録簿で回す
const fast = { ...reg, growth: { ...reg.growth, hpScale: 1 } };
const stage = (id: string) => reg.stages.find((s) => s.id === id)!;

describe('runBattle', () => {
  it('ステージ1が上限の時間内に終わり、人数が合う', () => {
    const out = runBattle(fast, stage('stage1'), newSave(reg), 1);
    expect(['victory', 'defeat', 'timeout']).toContain(out.result);
    expect(out.seconds).toBeLessThanOrEqual(BATTLE_TIME_LIMIT + BATTLE_DT);
    expect(out.deployed).toBe(4);
    expect(out.survivors).toBeLessThanOrEqual(out.deployed);
  });

  it('同じ引数なら同じ結果になる', () => {
    const a = runBattle(fast, stage('stage1'), newSave(reg), 7);
    const b = runBattle(fast, stage('stage1'), newSave(reg), 7);
    expect([a.result, a.seconds, a.survivors]).toEqual([b.result, b.seconds, b.survivors]);
  });

  it('ステージ4で村へ寄って ally07 が加わる', () => {
    const save = { ...newSave(reg), members: [] };
    const joined = [1, 2, 3, 4, 5].map((seed) => runBattle(fast, stage('stage3'), save, seed).state.joined);
    expect(joined.some((j) => j.includes('ally07'))).toBe(true);
  });

  it('ステージ2は開始時に ally05・ally16 が加わり6人で出る', () => {
    const out = runBattle(fast, stage('stage2'), { ...newSave(reg), members: [] }, 1);
    expect(out.state.joined).toEqual(['ally05', 'ally16']);
    expect(out.deployed).toBe(6);
  });

  it('敵が残っている間は、全員の move の目的地が敵の位置のどれかになる', () => {
    const state = createBattleState(reg, stage('stage1'), newSave(reg), 1);
    beginBattle(state);
    const memory = new Map();
    let checked = 0;
    for (let tick = 0; tick < 600 && state.phase === 'battle'; tick++) {
      const enemies = state.units.filter((u) => u.side === 'enemy' && !u.retired && u.hp > 0);
      const cmds = botCommands(state, tick, memory);
      if (enemies.length > 0) {
        for (const c of cmds) {
          if (c.type !== 'move') continue;
          checked++;
          expect(enemies.some((e) => e.pos.x === c.dest.x && e.pos.y === c.dest.y)).toBe(true);
        }
      }
      step(state, cmds, BATTLE_DT);
    }
    expect(checked).toBeGreaterThan(0);
  });

  it('ステージ3は seed が違えば seconds が全部同じにはならない（ステージ2は守り切るで、秒が制限時間に固定される）', () => {
    const secs = [1, 2, 3, 4, 5, 6, 7, 8].map((seed) => runBattle(fast, stage('stage3'), newSave(reg), seed).seconds);
    expect(new Set(secs).size).toBeGreaterThan(1);
  }, 60_000);

  it('ステージ7で ally06 が説得で加わる', () => {
    const joined = [1, 2, 3, 4, 5].map((seed) => runBattle(fast, stage('stage6'), newSave(reg), seed).state.joined);
    expect(joined.some((j) => j.includes('ally06'))).toBe(true);
  }, 60_000);

  it('ステージ9で ally08 が説得で加わる', () => {
    const joined = [1, 2, 3, 4, 5].map((seed) => runBattle(fast, stage('stage8'), newSave(reg), seed).state.joined);
    expect(joined.some((j) => j.includes('ally08'))).toBe(true);
  }, 60_000);
});

describe('botCommands の動き', () => {
  const battleOf = (s: StageDefLike): BattleState => {
    const state = createBattleState(reg, s, newSave(reg), 1);
    beginBattle(state);
    return state;
  };
  type StageDefLike = ReturnType<typeof stage>;
  const moves = (cmds: ReturnType<typeof botCommands>) => cmds.flatMap((c) => (c.type === 'move' ? [c] : []));
  const players = (state: BattleState) => state.units.filter((u) => u.side === 'player');
  const spawnerOnly = (): StageDefLike => ({
    ...stage('stage1'),
    enemies: [],
    waves: [{ at: 9999, enemies: [{ defId: 'narazumono', pos: { x: 48, y: 208 } }] }],
  });

  it('交戦中（engagedWith あり）の味方には move を出さない', () => {
    const state = battleOf(stage('stage1'));
    const [engaged, ...others] = players(state);
    engaged!.engagedWith = state.units.find((u) => u.side === 'enemy')!.uid;
    const ms = moves(botCommands(state, 0));
    expect(ms.some((c) => c.uid === engaged!.uid)).toBe(false);
    for (const o of others) expect(ms.some((c) => c.uid === o.uid)).toBe(true);
  });

  it('敵がいなくても湧き残りがあれば move を出さず、時間切れになる', () => {
    const s = spawnerOnly();
    expect(moves(botCommands(battleOf(s), 0))).toEqual([]);
    const out = runBattle(fast, s, newSave(reg), 1);
    expect(out.result).toBe('timeout');
    // 1/60 の足し算の誤差で 54001 tick 目に入らない（ちょうど 54000 tick で打ち切る）
    expect(Math.round(out.seconds / BATTLE_DT)).toBe(Math.round(BATTLE_TIME_LIMIT / BATTLE_DT));
  }, 60_000);

  it('敵が 0 体で湧き残りも無ければ、全員がゴールへ move する', () => {
    const s = { ...stage('stage1'), enemies: [], waves: [] };
    const state = battleOf(s);
    const ms = moves(botCommands(state, 0));
    expect(ms.length).toBe(players(state).length);
    for (const c of ms) expect(c.dest).toEqual(reachOf(s).pos);
  });

  it('survive のステージで敵が 0 体のとき、ボットは move を出さない（ゴールへ向かわない）', () => {
    const s = { ...stage('stage1'), enemies: [], waves: [], victory: { type: 'survive' as const, seconds: 240 } };
    expect(moves(botCommands(battleOf(s), 0))).toEqual([]);
  });

  it('survive のステージで敵が 0 体になったとき、移動中の味方には今の位置への move を出して止める', () => {
    const s = { ...stage('stage1'), enemies: [], waves: [], victory: { type: 'survive' as const, seconds: 240 } };
    const state = battleOf(s);
    const walking = players(state)[0]!;
    walking.goalPos = { x: walking.pos.x + 100, y: walking.pos.y };
    const ms = moves(botCommands(state, 0));
    expect(ms.map((c) => c.uid)).toEqual([walking.uid]);
    expect(ms[0]!.dest).toEqual(walking.pos);
  });

  it('survive のステージで敵がいるとき、ボットは最寄りの敵へ move する', () => {
    const s = { ...stage('stage1'), victory: { type: 'survive' as const, seconds: 240 } };
    const state = battleOf(s);
    const ms = moves(botCommands(state, 0));
    expect(ms.length).toBeGreaterThan(0);
    const foes = state.units.filter((u) => u.side === 'enemy');
    for (const c of ms) expect(foes.some((e) => e.pos.x === c.dest.x && e.pos.y === c.dest.y)).toBe(true);
  });

  it('annihilate のステージで、ボットは最寄りの敵へ move する。敵が 0 体なら留まる', () => {
    const s = { ...stage('stage1'), victory: { type: 'annihilate' as const } };
    const state = battleOf(s);
    const ms = moves(botCommands(state, 0));
    expect(ms.length).toBeGreaterThan(0);
    const foes = state.units.filter((u) => u.side === 'enemy');
    for (const c of ms) expect(foes.some((e) => e.pos.x === c.dest.x && e.pos.y === c.dest.y)).toBe(true);
    const empty = { ...s, enemies: [], waves: [] };
    expect(moves(botCommands(battleOf(empty), 0))).toEqual([]);
  });

  it('annihilate のステージを、ボットが最後まで戦って勝てる（出ていない波が残る間は留まる）', () => {
    const s = {
      ...stage('stage1'),
      victory: { type: 'annihilate' as const },
      waves: [{ at: 5, enemies: [{ defId: 'narazumono', pos: stage('stage1').enemies[0]!.pos }] }],
    };
    const out = runBattle(fast, s, newSave(reg), 1);
    expect(out.result).toBe('victory');
    expect(out.state.wavesSpawned).toBe(1);
    expect(out.enemiesLeft).toBe(0);
  }, 60_000);

  it('反応の遅れが過ぎるまで move は出さないが、必殺技は出す', () => {
    const state = battleOf(stage('stage1'));
    const delays = new Map(players(state).map((u) => [u.uid, 1.0]));
    const early = botCommands(state, 0, new Map(), delays);
    expect(moves(early)).toEqual([]);
    expect(early.some((c) => c.type === 'skill')).toBe(true);
    state.time = 1.0;
    expect(moves(botCommands(state, 0, new Map(), delays)).length).toBe(players(state).length);
  });

  it('他の敵が残っている間は、説得の相手へは persuader の味方だけが向かう', () => {
    const state = battleOf(stage('stage6'));
    const foe = state.units.find((u) => u.side === 'enemy' && u.persuasion !== null)!;
    const persuader = players(state).find((u) => u.defId === 'mist')!;
    expect(state.units.some((u) => u.side === 'enemy' && u.persuasion === null)).toBe(true);
    const toFoe = moves(botCommands(state, 0)).filter((c) => c.dest.x === foe.pos.x && c.dest.y === foe.pos.y);
    expect(toFoe.map((c) => c.uid)).toEqual([persuader.uid]);
  });
});

describe('goalSafeDest', () => {
  const victory = { type: 'reach', pos: { x: 240, y: 48 }, radius: 40, by: 'any' } as const;
  it('ゴールの内側の点は半径 + 20 の円周へ押し出す', () => {
    expect(goalSafeDest({ x: 240, y: 68 }, victory)).toEqual({ x: 240, y: 108 });
  });
  it('外側の点はそのまま', () => {
    expect(goalSafeDest({ x: 240, y: 200 }, victory)).toEqual({ x: 240, y: 200 });
  });
  it('中心と同じ点は真下へ押し出す', () => {
    expect(goalSafeDest({ x: 240, y: 48 }, victory)).toEqual({ x: 240, y: 108 });
  });
});

it('ボットは敵が残っている間、ゴールの半径 + 20 の内側へ move を出さない', () => {
  const state = createBattleState(reg, stage('stage1'), newSave(reg), 1);
  beginBattle(state);
  const { pos, radius } = reachOf(state.stage);
  const foe = state.units.find((u) => u.side === 'enemy')!;
  foe.pos = { x: pos.x + 5, y: pos.y + 5 }; // ゴールの中に敵がいる
  const ms = botCommands(state, 0, new Map()).filter((c) => c.type === 'move');
  expect(ms.length).toBeGreaterThan(0);
  for (const c of ms) {
    if (c.type !== 'move') continue;
    expect(Math.hypot(c.dest.x - pos.x, c.dest.y - pos.y)).toBeGreaterThanOrEqual(radius + 20 - 1e-6);
  }
});

it('runBattle の pinched は、pinchShown が立った味方の数と同じ', () => {
  const out = runBattle(fast, stage('stage1'), newSave(reg), 1);
  const flagged = out.state.units.filter((u) => u.side === 'player' && u.pinchShown).length;
  expect(out.pinched).toBe(flagged);
  // 立った味方がいる戦闘でも確かめる（立っていない戦闘だけだと 0 = 0 で通ってしまう）
  const state = createBattleState(reg, stage('stage1'), newSave(reg), 1);
  beginBattle(state);
  const [a, b] = state.units.filter((u) => u.side === 'player');
  a!.pinchShown = true;
  b!.pinchShown = true;
  state.units.find((u) => u.side === 'enemy')!.pinchShown = true; // 敵は数えない
  expect(pinchedCount(state)).toBe(2);
});

it('runBattle は終了時の敵の残り（生きている敵 + 湧き残り）を返す', () => {
  const out = runBattle(fast, stage('stage1'), newSave(reg), 1);
  const alive = out.state.units.filter((u) => u.side === 'enemy' && !u.retired && u.hp > 0).length;
  const spawnLeft = out.state.stage.waves
    .slice(out.state.wavesSpawned)
    .reduce((a, w) => a + w.enemies.length, 0);
  expect(out.enemiesLeft).toBe(alive + spawnLeft);
});

// 石のマスがある石切り場（stage5）の地図で見る。今は守り切るステージだが、ゴールの円は reach と同じ形で渡す
const GOAL = { type: 'reach' as const, pos: { x: 240, y: 48 }, radius: 40, by: 'any' as const };

describe('ゴールの円を避ける目的地', () => {
  const s6 = () => createBattleState(reg, stage('stage5'), newSave(reg), 1);
  it('walkableSafeDest: 押し出した先が石のマスなら、円の外の歩けるマスへ寄せる（s6 の湧き位置）', () => {
    const state = s6();
    const v = GOAL;
    const out = walkableSafeDest(state.grid, { x: 240, y: 80 }, v);
    expect(isWalkableAt(state.grid, out)).toBe(true);
    expect(Math.hypot(out.x - v.pos.x, out.y - v.pos.y)).toBeGreaterThanOrEqual(v.radius + 20 - 1e-6);
  });
  it('routeAvoidingGoal: 最短の道がゴールを横切るとき、円を通らない道の途中の点を返す（s6 の上の通路）', () => {
    const state = s6();
    const v = GOAL;
    const from = { x: 270, y: 230 };
    const dest = { x: 112, y: 100 };
    const w = routeAvoidingGoal(state.grid, from, dest, v);
    expect(w).not.toEqual(dest);
    expect(distanceToSegment(v.pos, from, w)).toBeGreaterThanOrEqual(v.radius + 20 - 1e-6);
  });
  it('routeAvoidingGoal: まっすぐ行けて円を通らないなら dest のまま', () => {
    const state = s6();
    const dest = { x: 240, y: 560 };
    expect(routeAvoidingGoal(state.grid, { x: 240, y: 620 }, dest, GOAL)).toEqual(dest);
  });
});

describe('ゴールの円に入りかけた味方', () => {
  const s6 = () => createBattleState(reg, stage('stage6'), newSave(reg), 1);
  it('routeAvoidingGoal: 円の中にいる点からは、まず円の外（半径 + 20 以上、すぐ近く）へ出る点を返す', () => {
    const state = s6();
    const v = reachOf(state.stage);
    const from = { x: v.pos.x - 16, y: v.pos.y + 30 }; // 円の中（距離 34）
    const w = routeAvoidingGoal(state.grid, from, { x: 112, y: 100 }, v);
    const d = Math.hypot(w.x - v.pos.x, w.y - v.pos.y);
    expect(d).toBeGreaterThanOrEqual(v.radius + 20 - 1e-6);
    expect(d).toBeLessThanOrEqual(v.radius + 20 + state.grid.cell * 1.5); // 押し出し先が石なら、近くの歩けるマスの中心
  });

  it('ボットは、敵が残るのに半径 + 14 の内側へ入りかけた味方へ、60 tick を待たず move を出し直す', () => {
    const state = s6();
    beginBattle(state);
    const v = reachOf(state.stage);
    const roran = state.units.find((u) => u.side === 'player' && u.defId === 'roran')!;
    roran.pos = { x: v.pos.x + 10, y: v.pos.y + v.radius + 6 }; // 縁のすぐ外（距離 46 < 54）
    roran.engagedWith = null;
    const memory = new Map();
    const moveFor = (tick: number) => botCommands(state, tick, memory).filter((c) => c.type === 'move' && c.uid === roran.uid);
    expect(moveFor(0).length).toBe(1);
    expect(moveFor(1).length).toBe(1); // 同じ目標でも、縁の近くなら 1 tick 後にも出す
  });

  it('縁から遠い味方には、今までどおり 60 tick は出し直さない', () => {
    const state = s6();
    beginBattle(state);
    const v = reachOf(state.stage);
    const roran = state.units.find((u) => u.side === 'player' && u.defId === 'roran')!;
    roran.pos = { x: v.pos.x, y: v.pos.y + 300 };
    roran.engagedWith = null;
    const memory = new Map();
    const moveFor = (tick: number) => botCommands(state, tick, memory).filter((c) => c.type === 'move' && c.uid === roran.uid);
    expect(moveFor(0).length).toBe(1);
    expect(moveFor(1).length).toBe(0);
  });
});

describe('目的地のマスの中心が円の中のとき（レビューの指摘）', () => {
  // 32px の開けた 10×10。ゴールは (112,112)、半径 40（立入禁止の円は半径 60）。敵はゴールの中の (117,117)
  const open = makeGrid(32, Array.from({ length: 10 }, () => '.'.repeat(10)));
  const victory = { type: 'reach', pos: { x: 112, y: 112 }, radius: 40, by: 'any' } as const;
  const enemy = { x: 117, y: 117 };

  it('walkableSafeDest: 押し出した点が円の外でも、そのマスの中心が円の中なら、中心も円の外のマスへ寄せる', () => {
    const dest = walkableSafeDest(open, enemy, victory);
    const cellC = cellCenter(open, cellIndexAt(open, dest));
    expect(Math.hypot(cellC.x - victory.pos.x, cellC.y - victory.pos.y)).toBeGreaterThanOrEqual(victory.radius + 20 - 1e-6);
  });

  it('routeAvoidingGoal: 経路が円を通らない（円の反対側から、円の中の敵へ向かうとき）', () => {
    const dest = walkableSafeDest(open, enemy, victory);
    const from = { x: 16, y: 16 };
    const w = routeAvoidingGoal(open, from, dest, victory);
    expect(distanceToSegment(victory.pos, from, w)).toBeGreaterThanOrEqual(victory.radius + 20 - 1e-6);
  });
});

describe('出発のマスの中心が円の中のとき（レビューの指摘 2）', () => {
  const open = makeGrid(32, Array.from({ length: 10 }, () => '.'.repeat(10)));
  const victory = { type: 'reach', pos: { x: 112, y: 112 }, radius: 40, by: 'any' } as const;

  it('円の外にいても、マスの中心が円の中なら、その場に留まらず円の外のマスへ出る点を返す', () => {
    const from = { x: 155, y: 155 }; // 円の外（距離 約 61）。マスの中心 (144,144) は円の中（距離 約 45）
    expect(Math.hypot(from.x - victory.pos.x, from.y - victory.pos.y)).toBeGreaterThanOrEqual(victory.radius + 20);
    const w = routeAvoidingGoal(open, from, { x: 16, y: 16 }, victory);
    expect(w).not.toEqual(from);
    const c = cellCenter(open, cellIndexAt(open, w));
    expect(Math.hypot(c.x - victory.pos.x, c.y - victory.pos.y)).toBeGreaterThanOrEqual(victory.radius + 20 - 1e-6);
  });
});

describe('出発のマスの中心が円の中のとき: 脱出先までの経路（レビューの指摘 3）', () => {
  const victory = { type: 'reach', pos: { x: 112, y: 112 }, radius: 40, by: 'any' } as const;
  it('脱出先への線がゴールの勝利半径を横切るなら、向かわずその場に留まる', () => {
    // 行 4 だけが細い通路（col 1〜4）。円の外へ出る道が、ゴールのすぐそばを通る
    const rows = Array.from({ length: 10 }, (_, y) => (y === 4 ? '#....#####' : '##########'));
    const grid = makeGrid(32, rows);
    const from = { x: 155, y: 155 }; // 円の外（距離 約 61）。マスの中心 (144,144) は円の中
    const w = routeAvoidingGoal(grid, from, { x: 48, y: 144 }, victory);
    expect(w).toEqual(from);
  });
});

describe('runBattle の編成', () => {
  it('渡した編成で出撃する', () => {
    const out = runBattle(fast, stage('stage1'), newSave(reg), 1, ['roran', 'ines', 'mist']);
    const defIds = out.state.units.filter((u) => u.side === 'player').map((u) => u.defId).sort();
    expect(defIds).toEqual(['ines', 'mist', 'roran']);
  });

  it('編成を渡さなければ自動の決め方（4 人）', () => {
    const out = runBattle(fast, stage('stage1'), newSave(reg), 1);
    expect(out.state.units.filter((u) => u.side === 'player').length).toBe(4);
  });
});

describe('botCommands: 回復専門の仲間', () => {
  const dist = (p: { x: number; y: number }, q: { x: number; y: number }) => Math.hypot(p.x - q.x, p.y - q.y);
  /** ステージ 2 を始め、ally16 の近くに敵を置いて、ほかの味方を決まった HP・位置にする */
  function healerField(): { state: BattleState; healer: BattleState['units'][number] } {
    const state = createBattleState(reg, stage('stage2'), { ...newSave(reg), members: [] }, 1);
    beginBattle(state);
    const healer = state.units.find((u) => u.defId === 'ally16')!;
    return { state, healer };
  }
  const moveOf = (cmds: ReturnType<typeof botCommands>, uid: string) =>
    cmds.find((c) => c.type === 'move' && c.uid === uid) as { type: 'move'; uid: string; dest: { x: number; y: number } } | undefined;

  it('heal のユニットには、敵でなく HP の割合が一番低い味方（自分を除く）の方へ move を出す', () => {
    const { state, healer } = healerField();
    const others = state.units.filter((u) => u.side === 'player' && u.uid !== healer.uid);
    for (const u of others) u.hp = Math.floor(u.maxHp * 0.8);
    // 一番遠い味方を一番弱らせる。敵は回復役のすぐ近くに置く
    const weakest = others.reduce((a, b) => (dist(b.pos, healer.pos) > dist(a.pos, healer.pos) ? b : a));
    weakest.hp = Math.floor(weakest.maxHp * 0.4);
    const foe = state.units.find((u) => u.side === 'enemy')!;
    foe.pos = { x: healer.pos.x + 20, y: healer.pos.y };
    const dest = moveOf(botCommands(state, 0, new Map()), healer.uid)!.dest;
    expect(dist(dest, weakest.pos)).toBeLessThan(dist(dest, foe.pos));
  });

  it('味方が全員満タンなら一番近い味方の方へ向かう', () => {
    const { state, healer } = healerField();
    const others = state.units.filter((u) => u.side === 'player' && u.uid !== healer.uid);
    for (const u of others) u.hp = u.maxHp;
    const nearest = others.reduce((a, b) => (dist(b.pos, healer.pos) < dist(a.pos, healer.pos) ? b : a));
    const foe = state.units.find((u) => u.side === 'enemy')!;
    foe.pos = { x: healer.pos.x - 20, y: healer.pos.y };
    const dest = moveOf(botCommands(state, 0, new Map()), healer.uid)!.dest;
    expect(dist(dest, nearest.pos)).toBeLessThan(dist(dest, foe.pos));
  });
});

describe('emptySeconds（敵が 1 体もいない秒数）', () => {
  it('敵も波も無いステージでは、戦闘の秒数とほぼ同じ', () => {
    const bare = { ...stage('stage1'), enemies: [], waves: [] };
    const out = runBattle(fast, bare, newSave(reg), 1);
    expect(out.seconds).toBeGreaterThan(0);
    expect(out.emptySeconds).toBeCloseTo(out.seconds, 1);
  });

  it('敵がいる間は数えない（0 以上、戦闘の秒数より短い）', () => {
    const out = runBattle(fast, stage('stage1'), newSave(reg), 1);
    expect(out.emptySeconds).toBeGreaterThanOrEqual(0);
    expect(out.emptySeconds).toBeLessThan(out.seconds);
  });
});

describe('longestEmptySeconds（敵が 1 体もいない状態が続いた最長の秒数）', () => {
  it('敵も波も無いステージでは、戦闘の秒数とほぼ同じ（途切れない 1 区間）', () => {
    const bare = { ...stage('stage1'), enemies: [], waves: [] };
    const out = runBattle(fast, bare, newSave(reg), 1);
    expect(out.longestEmptySeconds).toBeCloseTo(out.seconds, 1);
  });

  it('合計（emptySeconds）を超えない', () => {
    const out = runBattle(fast, stage('stage1'), newSave(reg), 1);
    expect(out.longestEmptySeconds).toBeGreaterThanOrEqual(0);
    expect(out.longestEmptySeconds).toBeLessThanOrEqual(out.emptySeconds + 1e-9);
  });
});

describe('操作の遅れ', () => {
  const oneFoe = () => ({ ...stage('stage1'), enemies: stage('stage1').enemies.slice(0, 1), waves: [] });
  const battle = (): BattleState => {
    const state = createBattleState(reg, oneFoe(), newSave(reg), 1);
    beginBattle(state);
    return state;
  };
  const players = (state: BattleState) => state.units.filter((u) => u.side === 'player');
  const foeUid = (state: BattleState) => state.units.find((u) => u.side === 'enemy')!.uid;
  const moves = (cmds: ReturnType<typeof botCommands>) => cmds.flatMap((c) => (c.type === 'move' ? [c] : []));
  const skills = (cmds: ReturnType<typeof botCommands>) => cmds.filter((c) => c.type === 'skill');
  const call = (state: BattleState, tick: number, mem: Map<string, { key: string; tick: number }>, clock: { nextMoveAt: number; nextSkillAt: number }) =>
    botCommands(state, tick, mem, new Map(), HUMAN_LAG, clock);

  it('遅れありでは、1 tick に出す move は 1 つまで', () => {
    const state = battle();
    expect(players(state).length).toBeGreaterThanOrEqual(3);
    const ms = moves(call(state, 0, new Map(), { nextMoveAt: 0, nextSkillAt: 0 }));
    expect(ms.length).toBe(1);
  });

  it('move を出したら moveGap が過ぎるまで次の move を出さない', () => {
    const state = battle();
    const mem = new Map();
    const clock = { nextMoveAt: 0, nextSkillAt: 0 };
    expect(moves(call(state, 0, mem, clock)).length).toBe(1);
    state.time = 0.49;
    expect(moves(call(state, 1, mem, clock)).length).toBe(0);
    state.time = 0.5;
    expect(moves(call(state, 2, mem, clock)).length).toBe(1);
  });

  it('目標が変わった人を、出し直しの人より先に出す', () => {
    const state = battle();
    const key = foeUid(state);
    const [changed, ...rest] = players(state);
    const mem = new Map<string, { key: string; tick: number }>();
    mem.set(changed!.uid, { key: 'old', tick: 100 });
    rest.forEach((u, i) => mem.set(u.uid, { key, tick: i }));
    const ms = moves(call(state, 100, mem, { nextMoveAt: 0, nextSkillAt: 0 }));
    expect(ms.map((c) => c.uid)).toEqual([changed!.uid]);
  });

  it('最後の指示から長い人を先に出す', () => {
    const state = battle();
    const key = foeUid(state);
    const ps = players(state);
    const mem = new Map<string, { key: string; tick: number }>();
    // 3 人目が一番古い。残りは出し直しの時が来ていない
    mem.set(ps[0]!.uid, { key, tick: 30 });
    mem.set(ps[1]!.uid, { key, tick: 20 });
    mem.set(ps[2]!.uid, { key, tick: 10 });
    for (const u of ps.slice(3)) mem.set(u.uid, { key, tick: 100 });
    const ms = moves(call(state, 100, mem, { nextMoveAt: 0, nextSkillAt: 0 }));
    expect(ms.map((c) => c.uid)).toEqual([ps[2]!.uid]);
    // 出した人だけ記憶が更新される
    expect(mem.get(ps[2]!.uid)!.tick).toBe(100);
    expect(mem.get(ps[1]!.uid)!.tick).toBe(20);
  });

  it('ゴールの近くにいる人が毎 tick 出し直しの枠を取らず、ほかの人にも回る', () => {
    const state = battle();
    const v = state.stage.victory;
    if (v.type !== 'reach') throw new Error('stage1 は reach のはず');
    const key = foeUid(state);
    const [near, ...rest] = players(state);
    near!.pos = { x: v.pos.x, y: v.pos.y + v.radius };
    const mem = new Map<string, { key: string; tick: number }>();
    mem.set(near!.uid, { key, tick: 99 });
    rest.forEach((u, i) => mem.set(u.uid, { key, tick: i }));
    const ms = moves(call(state, 100, mem, { nextMoveAt: 0, nextSkillAt: 0 }));
    expect(ms.map((c) => c.uid)).not.toEqual([near!.uid]);
    expect(ms.length).toBe(1);
  });

  it('必殺技は skillGap が過ぎるまで次の人のを出さない', () => {
    const state = battle();
    expect(players(state).filter((u) => u.skillId !== null && canUseSkill(state, u.uid)).length).toBeGreaterThanOrEqual(2);
    const clock = { nextMoveAt: 0, nextSkillAt: 0 };
    const mem = new Map();
    const first = skills(call(state, 0, mem, clock));
    expect(first.length).toBe(1);
    // 技が実際に発動した（クールダウンが進んだ）ことを真似る
    state.units.find((u) => u.uid === first[0]!.uid)!.skillCooldownUntil = 99;
    state.time = 0.99;
    expect(skills(call(state, 1, mem, clock)).length).toBe(0);
    state.time = 1.0;
    expect(skills(call(state, 2, mem, clock)).length).toBe(1);
  });

  it('発動しなかった技は skillGap を使わず、次の tick にほかの人の技を出す', () => {
    const state = battle();
    const clock = { nextMoveAt: 0, nextSkillAt: 0 };
    const mem = new Map();
    const first = skills(call(state, 0, mem, clock));
    expect(first.length).toBe(1);
    // クールダウンが進まない = 発動しなかった（例: 回復の技で HP の減った味方がいない）
    state.time = 0.05;
    const second = skills(call(state, 1, mem, clock));
    expect(second.length).toBe(1);
    expect(second[0]!.uid).not.toBe(first[0]!.uid);
  });

  it('NO_LAG では今までどおり全員に move を出す', () => {
    const state = battle();
    const ms = moves(botCommands(state, 0, new Map(), new Map(), NO_LAG));
    expect(ms.length).toBe(players(state).length);
  });
});

const spellAt = (pos: Vec2, radius = 48): PendingSpell => (
  { casterUid: 'e1', pos, radius, power: 20, startedAt: 0, landsAt: 3 }
);

describe('escapePoint', () => {
  // 真ん中の壁の右側のマスは、まっすぐは近いが、歩くと下を回るので遠い
  const grid = makeGrid(32, [
    '##########',
    '#....#...#',
    '#....#...#',
    '#....#...#',
    '#....#...#',
    '#........#',
    '##########',
  ]);

  it('歩けるマスの中心で、丸の中心から radius + 8 以上離れた、歩いて近いマスを返す', () => {
    const center = { x: 112, y: 48 };
    const p = escapePoint(grid, { x: 144, y: 48 }, spellAt(center), false)!;
    expect(isWalkableAt(grid, p)).toBe(true);
    expect(cellCenter(grid, cellIndexAt(grid, p))).toEqual(p);
    expect(Math.hypot(p.x - center.x, p.y - center.y)).toBeGreaterThanOrEqual(56);
    expect(p.x).toBeLessThan(160);
  });

  it('どこにも出られなければ null', () => {
    expect(escapePoint(grid, { x: 144, y: 48 }, spellAt({ x: 112, y: 48 }, 1000), false)).toBeNull();
    expect(escapePoint(grid, { x: 144, y: 48 }, spellAt({ x: 112, y: 48 }, 1000), true)).toBeNull();
  });
});

describe('botCommands: 大魔法とボス', () => {
  const ARENA: StageDef = {
    ...reg.stages[0]!,
    id: 'spell-bot', cell: 32, legend: undefined, darkness: undefined,
    mapRows: Array.from({ length: 15 }, () => '.'.repeat(30)),
    placement: { minY: 0, starts: [{ x: 16, y: 16 }] },
    roster: ['roran', 'ines'],
    enemies: [
      { defId: 'narazumono', pos: { x: 848, y: 48 }, ai: { kind: 'static' } },
      { defId: 'yumihei', pos: { x: 560, y: 240 }, ai: { kind: 'static' } },
    ],
    waves: [], joins: [], persuasions: [], villages: [],
    victory: { type: 'boss', defId: 'narazumono' },
    defeat: [{ type: 'allPlayerUnitsLost' }],
  };

  function arena(over: Partial<StageDef> = {}): { s: BattleState; roran: Unit; ines: Unit; boss: Unit; minion: Unit } {
    const s = createBattleState(reg, { ...ARENA, ...over }, { units: {}, members: [], claimed: [] }, 1);
    beginBattle(s);
    const of = (id: string): Unit => s.units.find((u) => u.defId === id)!;
    const roran = of('roran');
    const ines = of('ines');
    for (const u of [roran, ines]) u.skillId = null;
    roran.pos = { x: 480, y: 240 };
    ines.pos = { x: 200, y: 400 };
    return { s, roran, ines, boss: of('narazumono'), minion: of('yumihei') };
  }

  const movesOf = (cmds: ReturnType<typeof botCommands>) =>
    cmds.flatMap((c) => (c.type === 'move' ? [{ uid: c.uid, dest: c.dest }] : []));
  const gap = (a: Vec2, b: Vec2): number => Math.hypot(a.x - b.x, a.y - b.y);

  it('丸の中の仲間は、交戦中でも丸の外へ move する', () => {
    const { s, roran, minion } = arena();
    roran.engagedWith = minion.uid;
    s.spell = spellAt({ ...roran.pos });
    const move = movesOf(botCommands(s, 0)).find((m) => m.uid === roran.uid)!;
    expect(gap(move.dest, s.spell.pos)).toBeGreaterThan(48);
  });

  it('遅れがあるときは、丸の中の仲間を先にし、0.5 秒に 1 回の制限は守る', () => {
    const { s, ines } = arena();
    s.spell = spellAt({ ...ines.pos });
    const clock = { nextMoveAt: 0, nextSkillAt: 0 };
    const mem = new Map();
    const first = movesOf(botCommands(s, 0, mem, new Map(), HUMAN_LAG, clock));
    expect(first.map((m) => m.uid)).toEqual([ines.uid]);
    expect(movesOf(botCommands(s, 1, mem, new Map(), HUMAN_LAG, clock))).toEqual([]);
  });

  it('向かう敵が丸の中にいる仲間には move を出さず、移動中なら止める', () => {
    const { s, roran, boss } = arena();
    s.spell = spellAt({ ...boss.pos });
    expect(movesOf(botCommands(s, 0)).find((m) => m.uid === roran.uid)).toBeUndefined();
    roran.goalPos = { ...boss.pos };
    expect(movesOf(botCommands(s, 0)).find((m) => m.uid === roran.uid)).toEqual({ uid: roran.uid, dest: roran.pos });
  });

  it('行き先の要る技は、行き先が丸の中なら出さない', () => {
    const { s, roran, minion } = arena();
    roran.skillId = 'kakenukeru';
    roran.skillCooldownUntil = 0;
    const skills = () => botCommands(s, 0).filter((c) => c.type === 'skill');
    expect(skills()).toHaveLength(1);
    s.spell = spellAt({ ...minion.pos });
    expect(skills()).toHaveLength(0);
  });

  // 丸は仲間とボスを結ぶ線の途中にある（仲間もボスも丸の外）
  const BETWEEN = { x: 540, y: 240 };

  it('移動の線が丸を横切るなら move を出さず、移動中なら止める', () => {
    const { s, roran, boss } = arena();
    s.spell = spellAt(BETWEEN);
    expect(movesOf(botCommands(s, 0)).find((m) => m.uid === roran.uid)).toBeUndefined();
    roran.goalPos = { ...boss.pos };
    expect(movesOf(botCommands(s, 0)).find((m) => m.uid === roran.uid)).toEqual({ uid: roran.uid, dest: roran.pos });
  });

  it('止めた仲間には、丸が消えた次の tick で move を出し直す', () => {
    const { s, roran, boss } = arena();
    const mem = new Map();
    botCommands(s, 0, mem);
    s.spell = spellAt(BETWEEN);
    roran.goalPos = { ...boss.pos };
    botCommands(s, 1, mem);
    s.spell = null;
    roran.goalPos = null;
    expect(movesOf(botCommands(s, 2, mem)).find((m) => m.uid === roran.uid)).toEqual({ uid: roran.uid, dest: boss.pos });
  });

  it('交戦中でも、移動中の線が丸にかかるなら止める。かからなければ何も出さない', () => {
    const { s, roran, boss, minion } = arena();
    roran.engagedWith = minion.uid;
    roran.goalPos = { ...boss.pos };
    s.spell = spellAt({ x: 200, y: 100 });
    expect(movesOf(botCommands(s, 0)).find((m) => m.uid === roran.uid)).toBeUndefined();
    s.spell = spellAt(BETWEEN);
    expect(movesOf(botCommands(s, 0)).find((m) => m.uid === roran.uid)).toEqual({ uid: roran.uid, dest: roran.pos });
  });

  it.each(['kakenukeru', 'kyuukouka'])('%s は、敵が丸の外でも着地点が丸の中なら出さない', (skillId) => {
    const { s, roran, minion } = arena();
    roran.skillId = skillId;
    roran.skillCooldownUntil = 0;
    roran.pos = { x: 240, y: 400 };
    minion.pos = { x: 256, y: 176 };
    const skills = () => botCommands(s, 0).filter((c) => c.type === 'skill');
    expect(skills()).toHaveLength(1);
    // 4 マス（128px）先の着地点は丸の中。敵は丸の外
    s.spell = spellAt({ x: 240, y: 304 });
    expect(skills()).toHaveLength(0);
  });

  it('ボスを倒す条件では、近くに手下がいてもボスへ向かう。ほかの条件では最寄りの敵', () => {
    const boss = arena();
    const toBoss = movesOf(botCommands(boss.s, 0)).find((m) => m.uid === boss.roran.uid)!;
    expect(toBoss.dest).toEqual(boss.boss.pos);
    const other = arena({ victory: { type: 'annihilate' } });
    const toMinion = movesOf(botCommands(other.s, 0)).find((m) => m.uid === other.roran.uid)!;
    expect(toMinion.dest).toEqual(other.minion.pos);
  });
});
