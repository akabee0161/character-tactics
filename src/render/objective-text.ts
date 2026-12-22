import { wavesLeft } from '../core/spawns';
import type { BattleState, VictoryCond } from '../core/types';
import { formatClearTime } from '../core/clear-time';

/** 勝ちの条件の文言（戦闘の前と戦闘中に出す）。ゲーム内の文字なので漢字仮名交じり */
export function victoryLabel(cond: VictoryCond): string {
  switch (cond.type) {
    case 'reach': return 'ゴールに 着けば 勝ち';
    case 'survive': return `${formatClearTime(cond.seconds)} 守り切れば 勝ち`;
    case 'annihilate': return '敵を 全部 倒せば 勝ち';
    case 'boss': return 'ボスを 倒せば 勝ち';
  }
}

/** 戦闘中に上の帯へ出す「残り」。reach は出さない（null） */
export function victoryProgress(state: BattleState): string | null {
  const cond = state.stage.victory;
  switch (cond.type) {
    case 'reach': return null;
    case 'survive': return `残り ${formatClearTime(Math.ceil(Math.max(0, cond.seconds - state.time)))}`;
    case 'annihilate': {
      const alive = state.units.filter((u) => u.side === 'enemy' && !u.retired && u.hp > 0).length;
      return `残りの 敵 ${alive + wavesLeft(state)}`;
    }
    case 'boss': {
      const boss = state.units.find((u) => u.side === 'enemy' && u.defId === cond.defId);
      const ratio = boss === undefined || boss.retired ? 0 : Math.max(0, boss.hp) / boss.maxHp;
      return `ボスの 体力 ${Math.ceil(ratio * 100)}%`;
    }
  }
}

/** 結果の画面の見出し */
export function victoryHeading(cond: VictoryCond): string {
  switch (cond.type) {
    case 'reach': return '敵の 本拠地に 到達！';
    case 'survive': return '守り切った！';
    case 'annihilate': return '敵を 全部 倒した！';
    case 'boss': return 'ボスを 倒した！';
  }
}
