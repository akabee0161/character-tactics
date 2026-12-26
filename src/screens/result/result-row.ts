import { xpToNext } from '../../core/progress';
import type { Registry } from '../../engine/registry';
import type { XpGain } from '../../save/progression';

/** 結果の画面の仲間の行。xpRatio は次のレベルまでの経験値の割合（0〜1） */
export type ResultRow =
  | { type: 'joined' }
  | { type: 'level'; level: number; xpRatio: number; up: boolean };

export function resultRow(reg: Registry, gain: XpGain): ResultRow {
  if (gain.joined) return { type: 'joined' };
  const { level, xp } = gain.after;
  const need = xpToNext(level, reg.growth.xpPerLevel);
  return { type: 'level', level, xpRatio: need > 0 ? Math.min(1, xp / need) : 1, up: gain.leveledUp };
}
