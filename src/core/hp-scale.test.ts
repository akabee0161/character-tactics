import { describe, expect, it } from 'vitest';
import { skillParam } from '../engine/registry';
import { testRegistry } from './testing';

/**
 * hpScale 1 の時点（工程 1 の終わり）の技の基本量。
 * 最大 HP に対する技の効き方を保つため、hpScale を変えたら skills.json もこの式で掛け直す。
 * bowDamageCap は通常の攻撃（攻撃力 − 守備）にかかる上限なので掛けない
 */
const BASE_AT_HP_SCALE_1 = [
  ['omajinai', 'heal', 7], ['kakenukeru', 'damage', 2], ['hinoame', 'damage', 3],
  ['tsuki', 'damage', 4], ['tatakiwari', 'damage', 6], ['kyuukouka', 'damage', 3],
] as const;

describe('技の基本量は hpScale に比例する', () => {
  it.each(BASE_AT_HP_SCALE_1)('%s の %s は round(%i × hpScale)', (id, key, base) => {
    const reg = testRegistry();
    expect(skillParam(reg, id, key, -1)).toBe(Math.round(base * reg.growth.hpScale));
  });
});
