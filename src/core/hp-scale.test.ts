import { describe, expect, it } from 'vitest';
import { skillParam } from '../engine/registry';
import { testRegistry } from './testing';
import { BAR_MAX } from '../screens/shared/stat-card';

/**
 * hpScale 1 の時点（工程 1 の終わり）の技の基本量。
 * 最大 HP に対する技の効き方を保つため、hpScale を変えたら skills.json もこの式で掛け直す。
 * bowDamageCap は通常の攻撃（攻撃力 − 守備）にかかる上限なので掛けない
 */
const BASE_AT_HP_SCALE_1 = [
  ['omajinai', 'heal', 7], ['kakenukeru', 'damage', 2], ['hinoame', 'damage', 3],
  ['tsuki', 'damage', 4], ['tatakiwari', 'damage', 6], ['kyuukouka', 'damage', 3],
  ['teate', 'heal', 3],
] as const;

describe('技の基本量は hpScale に比例する', () => {
  it('heal か damage を持つ技は、すべて上の一覧にある（足した技の掛け忘れを見つける）', () => {
    const listed = new Set<string>(BASE_AT_HP_SCALE_1.map(([id]) => id));
    const scaled = [...testRegistry().skills.values()]
      .filter((sk) => 'heal' in sk.params || 'damage' in sk.params)
      .map((sk) => sk.id);
    expect(scaled.filter((id) => !listed.has(id))).toEqual([]);
  });

  it.each(BASE_AT_HP_SCALE_1)('%s の %s は round(%i × hpScale)', (id, key, base) => {
    const reg = testRegistry();
    expect(skillParam(reg, id, key, -1)).toBe(Math.round(base * reg.growth.hpScale));
  });
});

describe('BAR_MAX.maxHp は hpScale に合う（docs/development.md の決まり）', () => {
  it('190 × hpScale を 10 の倍数に切り上げた値', () => {
    expect(BAR_MAX.maxHp).toBe(Math.ceil((190 * testRegistry().growth.hpScale) / 10) * 10);
  });
});
