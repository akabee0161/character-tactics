import { describe, expect, it } from 'vitest';
import { testRegistry } from '../core/testing';
import { trialSave } from './trial';

const reg = testRegistry();

describe('trialSave', () => {
  it('指定のステージより前が全部クリア済みで、仲間は想定レベルの ±1', () => {
    const save = trialSave(reg, '?trial=stage20')!;
    const stage = reg.stages.find((s) => s.id === 'stage20')!;
    const before = reg.stages.slice(0, reg.stages.indexOf(stage)).map((s) => s.id);
    expect(save.clearedStageIds).toEqual(before);
    expect(save.members).toContain('ally17');
    for (const id of ['roran', 'ines', 'mist', 'gau', ...save.members]) {
      expect(Math.abs(save.units[id]!.level - stage.expectedLevel), id).toBeLessThanOrEqual(1);
    }
  });

  it('毎回同じセーブになる', () => {
    expect(trialSave(reg, '?trial=stage20')).toEqual(trialSave(reg, '?trial=stage20'));
  });

  it('知らないステージ・空・指定なしは null', () => {
    for (const search of ['?trial=nashi', '?trial=', '', '?shot']) expect(trialSave(reg, search), search).toBeNull();
  });
});

describe('trialSave のアイテム', () => {
  it('&items=garum でガルム用の 3 つを持って始まる', () => {
    expect(trialSave(reg, '?trial=stage10')!.items).toEqual([]);
    expect(trialSave(reg, '?trial=stage10&items=garum')!.items).toEqual(['pendant', 'book', 'flag']);
  });
  it('11 以降の試遊は真相を見た後', () => {
    const s = trialSave(reg, '?trial=stage11')!;
    expect([s.truthSeen, s.items.length]).toEqual([true, 3]);
  });
  it('20 の試遊は、指定が無ければ 6 つとも持ち、&items=garum で霧のあるザルバになる', () => {
    expect(trialSave(reg, '?trial=stage20')!.items).toHaveLength(6);
    expect(trialSave(reg, '?trial=stage20&items=garum')!.items).toEqual(['pendant', 'book', 'flag']);
  });
  it('持ち物を ID で選べる。知らない名前は数えない', () => {
    expect(trialSave(reg, '?trial=stage20&items=garum,bell,nashi')!.items).toEqual(['pendant', 'book', 'flag', 'bell']);
    expect(trialSave(reg, '?trial=stage20&items=zaruba')!.items).toEqual(['water', 'bell', 'stone']);
    expect(trialSave(reg, '?trial=stage20&items=')!.items).toEqual([]);
  });
});
