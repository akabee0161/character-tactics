import type { Vec2 } from '../../core/types';
import type { Registry } from '../../engine/registry';
import type { SaveData } from '../../save/save';
import { canVisit, isStageUnlocked, visibleStageCount } from '../../save/progression';
import { hitRect } from '../shared/hit';
import { enemyBtnIn, stageSlot, visitBtnIn } from './layout';

export type SelectTap = { type: 'stage'; index: number } | { type: 'enemies'; index: number } | { type: 'visit'; index: number } | { type: 'none' };

/** ステージ選択で押した場所の意味。p はスクロールを足した後の座標。まだ行けないステージは none */
export function stageTapTarget(reg: Registry, save: SaveData, p: Vec2): SelectTap {
  for (let i = 0; i < visibleStageCount(reg, save); i++) {
    const slot = stageSlot(i);
    if (!hitRect(slot, p) || !isStageUnlocked(reg, save, i)) continue;
    const withVisit = canVisit(save, reg.stages[i]!);
    if (withVisit && hitRect(visitBtnIn(slot), p)) return { type: 'visit', index: i };
    return hitRect(enemyBtnIn(slot, withVisit), p) ? { type: 'enemies', index: i } : { type: 'stage', index: i };
  }
  return { type: 'none' };
}
