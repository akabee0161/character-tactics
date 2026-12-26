import { describe, expect, it } from 'vitest';
import { beginBattle, createBattleState } from '../core/state';
import { testRegistry } from '../core/testing';
import type { BattleState, StageDef, VictoryCond } from '../core/types';
import { victoryProgress } from './objective';

function stateWith(victory: VictoryCond, over: Partial<StageDef> = {}): BattleState {
  const reg = testRegistry();
  const stage: StageDef = { ...reg.stages[0]!, victory, ...over };
  const state = createBattleState(reg, stage, { units: {}, members: [], claimed: [] }, 1);
  beginBattle(state);
  return state;
}

describe('victoryProgress', () => {
  it('survive は残り時間（端数は切り上げ。0 を下回らない）', () => {
    const s = stateWith({ type: 'survive', seconds: 240 });
    s.time = 100.4;
    expect(victoryProgress(s)).toEqual({ type: 'time', seconds: 140 });
    s.time = 239.5;
    expect(victoryProgress(s)).toEqual({ type: 'time', seconds: 1 });
    s.time = 250;
    expect(victoryProgress(s)).toEqual({ type: 'time', seconds: 0 });
  });

  it('annihilate は生きている敵 + 出ていない波の敵の数', () => {
    const wave = { at: 30, enemies: [
      { defId: 'narazumono', pos: { x: 48, y: 48 } }, { defId: 'narazumono', pos: { x: 80, y: 48 } }, { defId: 'narazumono', pos: { x: 112, y: 48 } },
    ] };
    const s = stateWith({ type: 'annihilate' }, { waves: [wave] });
    const alive = s.units.filter((u) => u.side === 'enemy' && !u.retired && u.hp > 0);
    for (const u of alive.slice(2)) u.retired = true; // 生きている敵を 2 体にする
    expect(victoryProgress(s)).toEqual({ type: 'foes', count: 5 });
  });

  it('reach は null（残りを出さない）', () => {
    expect(victoryProgress(stateWith({ type: 'reach', pos: { x: 0, y: 0 }, radius: 10, by: 'any' }))).toBeNull();
  });
});

describe('ボスを倒す条件の残り', () => {
  const cond = { type: 'boss' as const, defId: 'testboss' };

  it('残りはボスの体力の割合（倒れたら 0）', () => {
    const s = stateWith(cond);
    const boss = s.units.find((u) => u.side === 'enemy')!;
    boss.defId = 'testboss';
    boss.maxHp = 900;
    boss.hp = 450;
    expect(victoryProgress(s)).toEqual({ type: 'boss', defId: 'testboss', ratio: 0.5 });
    boss.hp = 0;
    expect(victoryProgress(s)).toEqual({ type: 'boss', defId: 'testboss', ratio: 0 });
    boss.retired = true;
    expect(victoryProgress(s)).toEqual({ type: 'boss', defId: 'testboss', ratio: 0 });
  });
});
