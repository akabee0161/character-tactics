import { describe, expect, it } from 'vitest';
import { skillSummary } from './skill-summary';
import { testRegistry } from './testing';

describe('skillSummary', () => {
  it('params の値を差し込む', () => {
    expect(skillSummary({ id: 'x', label: 'X', summary: '{duration}秒 +{power}', params: { duration: 8, power: 2, cooldown: 1 } }))
      .toBe('8秒 +2');
  });

  it('ハイフンを含むキーも差し込む', () => {
    expect(skillSummary({ id: 'x', label: 'X', summary: '{damage-rate}倍', params: { 'damage-rate': 7, cooldown: 1 } }))
      .toBe('7倍');
  });

  it('{heal}・{damage} には技を使う人の攻撃力（魔力）を足す。ほかの値は足さない', () => {
    const omajinai = { id: 'x', label: 'X', summary: 'HPを {heal} 回復（{range}）', params: { heal: 12, range: 200, cooldown: 1 } };
    expect(skillSummary(omajinai, 7)).toBe('HPを 19 回復（200）');
    expect(skillSummary(omajinai)).toBe('HPを 12 回復（200）');
    const dmg = { id: 'y', label: 'Y', summary: '{damage} ダメージ {power}', params: { damage: 14, power: 2, cooldown: 1 } };
    expect(skillSummary(dmg, 5)).toBe('19 ダメージ 2');
  });

  it('{heal} は 基本量 + round(power × hpScale)、{damage} は 基本量 + power', () => {
    const omajinai = { id: 'x', label: 'X', summary: 'HPを {heal} 回復（{range}）', params: { heal: 12, range: 200, cooldown: 1 } };
    expect(skillSummary(omajinai, 7, 2)).toBe('HPを 26 回復（200）');
    const hit = { id: 'y', label: 'Y', summary: '{damage} のダメージ', params: { damage: 12, cooldown: 1 } };
    expect(skillSummary(hit, 7, 2)).toBe('19 のダメージ');
  });

  it('本物の skills.json の全部の技に summary があり、差し込み忘れが無い', () => {
    const skills = [...testRegistry().skills.values()];
    expect(skills.length).toBeGreaterThan(0);
    for (const s of skills) {
      expect(skillSummary(s)).not.toMatch(/[{}]/);
      expect(skillSummary(s).length).toBeGreaterThan(0);
    }
  });
});
