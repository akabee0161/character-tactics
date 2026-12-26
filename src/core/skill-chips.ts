import { CHIP_PLACEHOLDER } from '../engine/schema/data-files';
import type { Chip, SkillDef } from '../engine/schema/data-files';

/** 技を使う人の攻撃力（魔力）を足して出す量。ダメージの技の damage（倍率なし）と、回復の技の heal（hpScale 倍） */
export const POWER_SKILL_PARAMS = ['damage', 'heal'] as const;

/**
 * 技の説明の記号の並び。`{名前}` を params の値に置き換える（検証は validateSkillsFile が済ませている）。
 * {damage} は 基本量 + power、{heal} は 基本量 + round(power × hpScale)（skillAmount と同じ式）。カードで見える数がそのまま実際の量になる
 */
export function skillChips(skill: SkillDef, power = 0, hpScale = 1): Chip[] {
  const fill = (text: string): string => text.replace(new RegExp(CHIP_PLACEHOLDER, 'g'), (_, key: string) => {
    if (!Object.hasOwn(skill.params, key)) return '';
    const base = skill.params[key]!;
    if (!(POWER_SKILL_PARAMS as readonly string[]).includes(key)) return String(base);
    return String(base + (key === 'heal' ? Math.round(power * hpScale) : power));
  });
  return skill.chips.map((c) => ({ icon: c.icon, text: fill(c.text) }));
}
