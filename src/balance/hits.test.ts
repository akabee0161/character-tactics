import { describe, expect, it } from 'vitest';
import { testRegistry } from '../core/testing';
import { hitsToKill, parseLevelArg, stageEnemyDefIds } from './hits';
import { makeEnemyUnit } from '../core/state';
import { createBattleState } from '../core/state';
import { expectedSave } from './party';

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

describe('parseLevelArg（npm run hits のレベル）', () => {
  it('1 以上の整数は数にする', () => {
    expect(parseLevelArg('1')).toBe(1);
    expect(parseLevelArg('18')).toBe(18);
  });
  it('0・小数・負・文字・空・桁が多すぎて安全な整数を超える数は NaN（拒否）', () => {
    for (const bad of ['0', '1.5', '-3', 'abc', '', '01', '9'.repeat(400), '9007199254740993']) {
      expect(Number.isNaN(parseLevelArg(bad)), bad.slice(0, 12)).toBe(true);
    }
  });
});

describe('stageEnemyDefIds（npm run hits の敵の一覧）', () => {
  it('最初の敵・波の敵・説得の相手を、重ねずに並べる', () => {
    const st = reg.stages.find((x) => x.persuasions.length > 0)!;
    const ids = stageEnemyDefIds(st);
    expect(new Set(ids).size).toBe(ids.length);
    for (const e of st.enemies) expect(ids).toContain(e.defId);
    for (const w of st.waves) for (const e of w.enemies) expect(ids).toContain(e.defId);
    for (const p of st.persuasions) expect(ids).toContain(p.foeId);
  });
});
