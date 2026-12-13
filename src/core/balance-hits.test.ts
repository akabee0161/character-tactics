import { describe, expect, it } from 'vitest';
import { testRegistry } from './testing';
import { hitsToKill } from './balance-hits';
import { makeEnemyUnit } from './state';
import { createBattleState } from './state';
import { expectedSave } from './balance-party';

const reg = testRegistry();
const stage = reg.stages[1]!;

function pair() {
  const state = createBattleState(reg, stage, expectedSave(reg, stage, stage.expectedLevel, 1), 1);
  const attacker = state.units.find((u) => u.side === 'player' && u.attack === 'melee')!;
  const victim = makeEnemyUnit(reg, 'x', stage.enemies[0]!.defId, { x: 0, y: 0 }, { kind: 'aggressive' }, 1);
  return { attacker, victim };
}

describe('hitsToKill', () => {
  it('HP ÷ ダメージ（computeDamage）を切り上げる', () => {
    const { attacker, victim } = pair();
    attacker.power = 10; attacker.attack = 'melee'; attacker.ignoresGuard = false;
    victim.guard = 2; victim.hp = 20; victim.bowDamageCap = null;
    expect(hitsToKill(attacker, victim)).toBe(3);
    victim.hp = 8;
    expect(hitsToKill(attacker, victim)).toBe(1);
  });

  it('弓は、防御側の bowDamageCap を超えない（盾持ちは矢が 1 まで）', () => {
    const { attacker, victim } = pair();
    attacker.power = 30; attacker.attack = 'bow'; attacker.ignoresGuard = false;
    victim.guard = 0; victim.hp = 10; victim.bowDamageCap = 1;
    expect(hitsToKill(attacker, victim)).toBe(10);
    victim.bowDamageCap = null;
    expect(hitsToKill(attacker, victim)).toBe(1);
  });

  it('守備が攻撃力以上でもダメージは 1', () => {
    const { attacker, victim } = pair();
    attacker.power = 10; attacker.attack = 'melee'; attacker.ignoresGuard = false;
    victim.guard = 20; victim.hp = 5; victim.bowDamageCap = null;
    expect(hitsToKill(attacker, victim)).toBe(5);
  });
});
