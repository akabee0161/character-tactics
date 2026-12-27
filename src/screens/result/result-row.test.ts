import { describe, expect, it } from 'vitest';
import { resultRow } from './result-row';
import { xpToNext } from '../../core/progress';
import { testRegistry } from '../../core/testing';

describe('resultRow', () => {
  const reg = testRegistry();

  it('レベルと、次のレベルまでの経験値の割合', () => {
    const need = xpToNext(3, reg.growth.xpPerLevel);
    expect(resultRow(reg, { id: 'roran', before: { level: 3, xp: 0 }, after: { level: 3, xp: need / 2 }, leveledUp: false, joined: false }))
      .toEqual({ type: 'level', level: 3, xpRatio: 0.5, up: false });
  });

  it('上がった行は上がった後のレベルと印', () => {
    expect(resultRow(reg, { id: 'roran', before: { level: 1, xp: 0 }, after: { level: 3, xp: 0 }, leveledUp: true, joined: false }))
      .toEqual({ type: 'level', level: 3, xpRatio: 0, up: true });
  });

  it('加入した行は、レベルが上がっていても加入の印だけ', () => {
    expect(resultRow(reg, { id: 'ally05', before: { level: 1, xp: 0 }, after: { level: 2, xp: 0 }, leveledUp: true, joined: true }))
      .toEqual({ type: 'joined' });
  });
});
