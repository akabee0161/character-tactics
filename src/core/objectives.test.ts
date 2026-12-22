import { describe, expect, it } from 'vitest';
import { beginBattle, createBattleState } from './state';
import { isDefeated, isVictorious, updateObjectives } from './objectives';
import { reachOf, testRegistry } from './testing';
import type { BattleState, Unit } from './types';

function fresh(): BattleState {
  const reg = testRegistry();
  const stage = reg.stages[0]!;
  const progress: Record<string, { level: number; xp: number }> = {};
  for (const id of reg.units.keys()) progress[id] = { level: 1, xp: 0 };
  const s = createBattleState(reg, stage, { units: progress, members: [], claimed: [] }, 1);
  beginBattle(s);
  return s;
}

function playerOf(s: BattleState, defId: string): Unit {
  return s.units.find((u) => u.side === 'player' && u.defId === defId)!;
}

describe('isVictorious: reach', () => {
  it('だれかが はんいに はいれば しょうり', () => {
    const s = fresh();
    const cond = { type: 'reach' as const, pos: { x: 400, y: 240 }, radius: 40, by: 'any' };
    expect(isVictorious(s, cond)).toBe(false);
    playerOf(s, 'roran').pos = { x: 400, y: 240 };
    expect(isVictorious(s, cond)).toBe(true);
  });

  it('はんいの ふちの そとなら しょうりに ならない', () => {
    const s = fresh();
    const cond = { type: 'reach' as const, pos: { x: 400, y: 240 }, radius: 40, by: 'any' };
    playerOf(s, 'roran').pos = { x: 441, y: 240 };
    expect(isVictorious(s, cond)).toBe(false);
  });

  it('by が していされていたら その ユニットだけ', () => {
    const s = fresh();
    const cond = { type: 'reach' as const, pos: { x: 400, y: 240 }, radius: 40, by: 'roran' };
    playerOf(s, 'ines').pos = { x: 400, y: 240 };
    expect(isVictorious(s, cond)).toBe(false);
    playerOf(s, 'roran').pos = { x: 400, y: 240 };
    expect(isVictorious(s, cond)).toBe(true);
  });

  it('たおれた ユニットは とうたつと みなさない', () => {
    const s = fresh();
    const cond = { type: 'reach' as const, pos: { x: 400, y: 240 }, radius: 40, by: 'any' };
    for (const u of s.units) {
      if (u.side === 'player') { u.pos = { x: 400, y: 240 }; u.retired = true; }
    }
    expect(isVictorious(s, cond)).toBe(false);
  });

  it('敵が はんいに いても しょうりに ならない', () => {
    const s = fresh();
    const cond = { type: 'reach' as const, pos: { x: 400, y: 240 }, radius: 40, by: 'any' };
    s.units.find((u) => u.side === 'enemy')!.pos = { x: 400, y: 240 };
    expect(isVictorious(s, cond)).toBe(false);
  });
});

describe('isDefeated', () => {
  it('unitLost: ごえい たいしょうが たおれたら はいぼく', () => {
    const s = fresh();
    const cond = { type: 'unitLost' as const, defIds: ['roran'] };
    expect(isDefeated(s, cond)).toBe(false);
    playerOf(s, 'roran').retired = true;
    expect(isDefeated(s, cond)).toBe(true);
  });

  it('unitLost: ふくすう していなら どれか 1つで はいぼく', () => {
    const s = fresh();
    const cond = { type: 'unitLost' as const, defIds: ['roran', 'ines'] };
    playerOf(s, 'ines').retired = true;
    expect(isDefeated(s, cond)).toBe(true);
  });

  it('unitLost: ごえい たいしょう いがいが たおれても はいぼくしない', () => {
    const s = fresh();
    const cond = { type: 'unitLost' as const, defIds: ['roran'] };
    playerOf(s, 'gau').retired = true;
    expect(isDefeated(s, cond)).toBe(false);
  });

  it('allPlayerUnitsLost: ぜんいん たおれたら はいぼく', () => {
    const s = fresh();
    const cond = { type: 'allPlayerUnitsLost' as const };
    for (const u of s.units) if (u.side === 'player') u.retired = true;
    expect(isDefeated(s, cond)).toBe(true);
  });

  it('allPlayerUnitsLost: 1にん のこっていれば はいぼくしない', () => {
    const s = fresh();
    const cond = { type: 'allPlayerUnitsLost' as const };
    const ps = s.units.filter((u) => u.side === 'player');
    ps.slice(1).forEach((u) => { u.retired = true; });
    expect(isDefeated(s, cond)).toBe(false);
  });
});

describe('updateObjectives', () => {
  it('とうたつしたら phase が victory に なる', () => {
    const s = fresh();
    playerOf(s, 'roran').pos = { ...reachOf(s.stage).pos };
    updateObjectives(s);
    expect(s.phase).toBe('victory');
  });

  it('ごえい たいしょうが たおれたら phase が defeat に なる', () => {
    const s = fresh();
    playerOf(s, 'roran').retired = true;
    updateObjectives(s);
    expect(s.phase).toBe('defeat');
  });

  it('どうじに せいりつしたら はいぼくが かつ', () => {
    const s = fresh();
    const roran = playerOf(s, 'roran');
    roran.pos = { ...reachOf(s.stage).pos };
    roran.retired = true;
    updateObjectives(s);
    expect(s.phase).toBe('defeat');
  });

  it('battle いがいの フェーズでは なにも しない', () => {
    const s = fresh();
    s.phase = 'placement';
    playerOf(s, 'roran').pos = { ...reachOf(s.stage).pos };
    updateObjectives(s);
    expect(s.phase).toBe('placement');
  });
});

describe('isVictorious: survive', () => {
  const cond = { type: 'survive' as const, seconds: 240 };

  it('時間が seconds に達する前は戦闘中、達したら勝ち', () => {
    const s = fresh();
    s.stage = { ...s.stage, victory: cond };
    s.time = 239.99;
    updateObjectives(s);
    expect(s.phase).toBe('battle');
    s.time = 240;
    updateObjectives(s);
    expect(s.phase).toBe('victory');
  });

  it('ロランが倒れた tick に seconds に達したら負け（負けを先に見る）', () => {
    const s = fresh();
    s.stage = { ...s.stage, victory: cond, defeat: [{ type: 'unitLost', defIds: ['roran'] }] };
    s.time = 240;
    playerOf(s, 'roran').retired = true;
    updateObjectives(s);
    expect(s.phase).toBe('defeat');
  });
});

describe('isVictorious: annihilate', () => {
  const cond = { type: 'annihilate' as const };
  const wave = { at: 30, enemies: [{ defId: 'narazumono', pos: { x: 48, y: 48 } }] };
  const clearEnemies = (s: BattleState) => {
    for (const u of s.units) if (u.side === 'enemy') u.retired = true;
  };

  it('生きている敵がいる間は勝ちにならない', () => {
    const s = fresh();
    expect(s.units.some((u) => u.side === 'enemy' && !u.retired)).toBe(true);
    expect(isVictorious(s, cond)).toBe(false);
  });

  it('敵が 0 体でも、まだ出ていない波があれば戦闘中', () => {
    const s = fresh();
    s.stage = { ...s.stage, victory: cond, waves: [wave] };
    clearEnemies(s);
    updateObjectives(s);
    expect(s.phase).toBe('battle');
  });

  it('波も出し終えて敵が 0 体なら勝ち', () => {
    const s = fresh();
    s.stage = { ...s.stage, victory: cond, waves: [wave] };
    s.wavesSpawned = 1;
    clearEnemies(s);
    updateObjectives(s);
    expect(s.phase).toBe('victory');
  });

  it('説得の相手（敵の側で生きている）が残っていれば戦闘中', () => {
    const s = fresh();
    s.stage = { ...s.stage, victory: cond };
    clearEnemies(s);
    const foe = s.units.find((u) => u.side === 'enemy')!;
    foe.retired = false;
    foe.persuasion = 0;
    updateObjectives(s);
    expect(s.phase).toBe('battle');
  });
});

describe('isVictorious: boss', () => {
  const cond = { type: 'boss' as const, defId: 'testboss' };
  const wave = { at: 30, enemies: [{ defId: 'narazumono', pos: { x: 48, y: 48 } }] };
  function withBoss(): { s: BattleState; boss: Unit } {
    const s = fresh();
    s.stage = { ...s.stage, victory: cond, waves: [wave], defeat: [{ type: 'unitLost', defIds: ['roran'] }] };
    const boss = s.units.find((u) => u.side === 'enemy')!;
    boss.defId = 'testboss';
    return { s, boss };
  }

  it('相手が生きていれば勝ちにならない', () => {
    const { s } = withBoss();
    expect(isVictorious(s, cond)).toBe(false);
  });

  it('相手を倒せば、手下と出ていない波が残っていても勝ち', () => {
    const { s, boss } = withBoss();
    boss.retired = true;
    expect(s.units.some((u) => u.side === 'enemy' && !u.retired)).toBe(true);
    expect(isVictorious(s, cond)).toBe(true);
  });

  it('同じ tick でロランとボスが倒れたら負け', () => {
    const { s, boss } = withBoss();
    boss.retired = true;
    playerOf(s, 'roran').retired = true;
    updateObjectives(s);
    expect(s.phase).toBe('defeat');
  });
});
