import { itemInReach } from './events';
import { distance } from './field';
import { wavesLeft } from './spawns';
import type { DefeatCond, VictoryCond } from '../engine/schema/stage-rules';
import type { BattleState, Unit } from './types';

function livingPlayers(state: BattleState): Unit[] {
  return state.units.filter((u) => u.side === 'player' && !u.retired);
}

/** 敵の側で生きているユニット（説得の相手も、倒すか加わるまで数える） */
function livingEnemies(state: BattleState): Unit[] {
  return state.units.filter((u) => u.side === 'enemy' && !u.retired && u.hp > 0);
}

export function isVictorious(state: BattleState, cond: VictoryCond): boolean {
  switch (cond.type) {
    case 'reach': {
      const candidates =
        cond.by === 'any'
          ? livingPlayers(state)
          : livingPlayers(state).filter((u) => u.defId === cond.by);
      return candidates.some((u) => distance(u.pos, cond.pos) <= cond.radius);
    }
    case 'survive':
      return state.time >= cond.seconds;
    case 'annihilate':
      return livingEnemies(state).length === 0 && wavesLeft(state) === 0;
    case 'boss':
      return !livingEnemies(state).some((u) => u.defId === cond.defId);
  }
}

export function isDefeated(state: BattleState, cond: DefeatCond): boolean {
  if (cond.type === 'allPlayerUnitsLost') return livingPlayers(state).length === 0;
  const living = new Set(livingPlayers(state).map((u) => u.defId));
  return cond.defIds.some((defId) => !living.has(defId));
}

/**
 * 敗北を先に見る。同じ tick で護衛対象が倒れかつ到達条件が満たされた場合は敗北とする。
 * 「守りきれなかったが目的地には着いた」を勝利にすると、護衛という目的が意味を失う。
 * survive で秒数に達した tick に負けの条件に当たっていたときも、同じく負け。
 * 村の会話と重なって拾うのを次の tick に送ったアイテムがあれば、勝ちも拾い終えるまで待つ（勝つと拾えなくなる）
 */
export function updateObjectives(state: BattleState): void {
  if (state.phase !== 'battle') return;
  for (const cond of state.stage.defeat) {
    if (isDefeated(state, cond)) {
      state.phase = 'defeat';
      return;
    }
  }
  if (itemInReach(state) === null && isVictorious(state, state.stage.victory)) state.phase = 'victory';
}
