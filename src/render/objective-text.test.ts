import { describe, expect, it } from 'vitest';
import { beginBattle, createBattleState } from '../core/state';
import { testRegistry } from '../core/testing';
import type { BattleState, StageDef, VictoryCond } from '../core/types';
import { victoryHeading, victoryLabel, victoryProgress } from './objective-text';

function stateWith(victory: VictoryCond, over: Partial<StageDef> = {}): BattleState {
  const reg = testRegistry();
  const stage: StageDef = { ...reg.stages[0]!, victory, ...over };
  const state = createBattleState(reg, stage, { units: {}, members: [], claimed: [] }, 1);
  beginBattle(state);
  return state;
}

describe('victoryLabel', () => {
  it('reach は「ゴールに 着けば 勝ち」', () => {
    expect(victoryLabel({ type: 'reach', pos: { x: 0, y: 0 }, radius: 10, by: 'any' })).toBe('ゴールに 着けば 勝ち');
  });
  it('survive は時間つき', () => {
    expect(victoryLabel({ type: 'survive', seconds: 240 })).toBe('4分0秒 守り切れば 勝ち');
    expect(victoryLabel({ type: 'survive', seconds: 45 })).toBe('45秒 守り切れば 勝ち');
  });
  it('annihilate は「敵を 全部 倒せば 勝ち」', () => {
    expect(victoryLabel({ type: 'annihilate' })).toBe('敵を 全部 倒せば 勝ち');
  });
});

describe('victoryProgress', () => {
  it('survive は残り時間（端数は切り上げ。0 を下回らない）', () => {
    const s = stateWith({ type: 'survive', seconds: 240 });
    s.time = 100.4;
    expect(victoryProgress(s)).toBe('残り 2分20秒');
    s.time = 239.5;
    expect(victoryProgress(s)).toBe('残り 1秒');
    s.time = 250;
    expect(victoryProgress(s)).toBe('残り 0秒');
  });

  it('annihilate は生きている敵 + 出ていない波の敵の数', () => {
    const wave = { at: 30, enemies: [
      { defId: 'narazumono', pos: { x: 48, y: 48 } }, { defId: 'narazumono', pos: { x: 80, y: 48 } }, { defId: 'narazumono', pos: { x: 112, y: 48 } },
    ] };
    const s = stateWith({ type: 'annihilate' }, { waves: [wave] });
    const alive = s.units.filter((u) => u.side === 'enemy' && !u.retired && u.hp > 0);
    for (const u of alive.slice(2)) u.retired = true; // 生きている敵を 2 体にする
    expect(victoryProgress(s)).toBe('残りの 敵 5');
  });

  it('reach は null（残りを出さない）', () => {
    expect(victoryProgress(stateWith({ type: 'reach', pos: { x: 0, y: 0 }, radius: 10, by: 'any' }))).toBeNull();
  });
});

describe('victoryHeading（結果の画面の見出し）', () => {
  it('勝ちの条件ごとの見出し', () => {
    expect(victoryHeading({ type: 'reach', pos: { x: 0, y: 0 }, radius: 10, by: 'any' })).toBe('敵の 本拠地に 到達！');
    expect(victoryHeading({ type: 'survive', seconds: 240 })).toBe('守り切った！');
    expect(victoryHeading({ type: 'annihilate' })).toBe('敵を 全部 倒した！');
  });
});

describe('ボスを倒す条件の文言', () => {
  const cond = { type: 'boss' as const, defId: 'testboss' };

  it('条件と見出し', () => {
    expect(victoryLabel(cond)).toBe('ボスを 倒せば 勝ち');
    expect(victoryHeading(cond)).toBe('ボスを 倒した！');
  });

  it('残りはボスの体力（切り上げ。倒れたら 0%）', () => {
    const s = stateWith(cond);
    const boss = s.units.find((u) => u.side === 'enemy')!;
    boss.defId = 'testboss';
    boss.maxHp = 900;
    boss.hp = 397;
    expect(victoryProgress(s)).toBe('ボスの 体力 45%');
    boss.hp = 0;
    expect(victoryProgress(s)).toBe('ボスの 体力 0%');
    boss.retired = true;
    expect(victoryProgress(s)).toBe('ボスの 体力 0%');
  });
});
