import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { SkillDef } from '../engine/schema/data-files';
import { skillChips } from './skill-chips';
import { testRegistry } from './testing';

const skill = (text: string, params: Record<string, number>): SkillDef => ({ id: 'x', label: 'X', chips: [{ icon: 'clock', text }], params });
const textOf = (s: SkillDef, power?: number, hpScale?: number) => skillChips(s, power, hpScale)[0]!.text;

describe('skillChips', () => {
  it('params の値を差し込み、絵はそのまま', () => {
    expect(skillChips(skill('{duration}秒', { duration: 8 }))).toEqual([{ icon: 'clock', text: '8秒' }]);
  });

  it('ハイフンを含むキーも差し込む', () => {
    expect(textOf(skill('×{damage-rate}', { 'damage-rate': 7 }))).toBe('×7');
  });

  it('{heal} は 基本量 + round(power × hpScale)、{damage} は 基本量 + power。ほかの値は足さない', () => {
    expect(textOf(skill('+{heal}', { heal: 12 }), 7, 2)).toBe('+26');
    expect(textOf(skill('+{heal}', { heal: 12 }))).toBe('+12');
    expect(textOf(skill('{damage}', { damage: 12 }), 7, 2)).toBe('19');
    expect(textOf(skill('+{power}', { power: 2 }), 7, 2)).toBe('+2');
  });

  it('本物の skills.json の全部の技に記号があり、差し込み忘れが無く、クラスの絵は画像がある', () => {
    const skills = [...testRegistry().skills.values()];
    expect(skills.length).toBeGreaterThan(0);
    for (const s of skills) {
      const chips = skillChips(s);
      expect(chips.length, s.id).toBeGreaterThan(0);
      for (const c of chips) {
        expect(c.text, s.id).not.toMatch(/[{}]/);
        if (c.icon.startsWith('role:')) expect(existsSync(`assets/images/role-${c.icon.slice(5)}.png`), c.icon).toBe(true);
      }
    }
  });
});
