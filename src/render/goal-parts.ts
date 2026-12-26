import { formatClearTime } from '../core/clear-time';
import type { BattleState } from '../core/types';
import type { InlinePart } from './inline';
import { foesLeft } from './objective';

const GOLD = '#ffd479';
const INK = '#f2efe4';
const MUTED = '#9fb3c4';
const ALERT = '#ff5a5a';

/** 勝ちの条件を小さく（上の帯の札）。着く: 靴→旗、守り切る: 盾と時間、全部倒す: どくろと剣、ボス: ボスの顔と剣 */
export function goalPillParts(state: BattleState): InlinePart[] {
  const icon = (name: 'boot' | 'arrow' | 'flag' | 'crown' | 'sword' | 'skull' | 'shield' | 'clock'): InlinePart => ({ icon: name, size: 22, color: GOLD });
  const cond = state.stage.victory;
  switch (cond.type) {
    case 'reach': return [icon('boot'), icon('arrow'), icon('flag')];
    case 'survive': return [icon('crown'), icon('shield'), icon('clock'), { text: formatClearTime(cond.seconds), px: 20, color: GOLD }];
    case 'annihilate': return [icon('crown'), icon('skull'), icon('sword')];
    case 'boss': return [icon('crown'), { face: cond.defId, size: 28, round: true }, icon('sword')];
  }
}

/** 勝ちの条件を大きく（配置の画面の札）。「これをすると → 王冠（勝ち）」の並び */
export function goalCardParts(state: BattleState): InlinePart[] {
  const arrow: InlinePart = { icon: 'arrow', size: 26, color: MUTED };
  const crown: InlinePart = { icon: 'crown', size: 34, color: GOLD };
  const sword: InlinePart = { icon: 'sword', size: 42, color: INK };
  const cond = state.stage.victory;
  switch (cond.type) {
    case 'reach': return [{ icon: 'boot', size: 42, color: INK }, arrow, { icon: 'flag', size: 42, color: GOLD }];
    case 'survive':
      return [
        { icon: 'shield', size: 42, color: '#8fc3f0' }, { icon: 'clock', size: 34, color: INK },
        { text: formatClearTime(cond.seconds), px: 28, color: INK, bold: true }, arrow, crown,
      ];
    case 'annihilate':
      return [sword, arrow, { icon: 'skull', size: 42, color: '#ff9a7a' }, { text: `×${foesLeft(state)}`, px: 28, color: INK, bold: true }, arrow, crown];
    case 'boss': return [sword, arrow, { face: cond.defId, size: 46, round: true, ring: ALERT }, arrow, crown];
  }
}
