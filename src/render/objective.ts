import { wavesLeft } from '../core/spawns';
import type { BattleState, VictoryCond } from '../core/types';
import type { IconName } from '../engine/schema/icon-names';

/** 勝ちの条件の絵（ステージ選択の枠・上の帯の札） */
export const GOAL_ICON: Record<VictoryCond['type'], IconName> = {
  reach: 'flag', survive: 'shield', annihilate: 'skull', boss: 'crown',
};

/** 生きている敵 + まだ出ていない波の敵の数 */
export function foesLeft(state: BattleState): number {
  return state.units.filter((u) => u.side === 'enemy' && !u.retired && u.hp > 0).length + wavesLeft(state);
}

/** 戦闘中に上の帯へ出す「残り」。survive は残り秒、annihilate は敵の数、boss は体力の割合（0〜1） */
export type VictoryProgress =
  | { type: 'time'; seconds: number }
  | { type: 'foes'; count: number }
  | { type: 'boss'; defId: string; ratio: number };

/** reach は出さない（null） */
export function victoryProgress(state: BattleState): VictoryProgress | null {
  const cond = state.stage.victory;
  switch (cond.type) {
    case 'reach': return null;
    case 'survive': return { type: 'time', seconds: Math.ceil(Math.max(0, cond.seconds - state.time)) };
    case 'annihilate': return { type: 'foes', count: foesLeft(state) };
    case 'boss': {
      const boss = state.units.find((u) => u.side === 'enemy' && u.defId === cond.defId);
      const ratio = boss === undefined || boss.retired ? 0 : Math.max(0, boss.hp) / boss.maxHp;
      return { type: 'boss', defId: cond.defId, ratio };
    }
  }
}
