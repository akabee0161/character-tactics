import { applyXp } from './progress';
import { statsForLevel } from './state';
import type { Registry } from '../engine/registry';
import type { BattleState, Unit, UnitStats } from './types';

/** 敵を倒したときの経験値。敵のレベルが 1 上がるごとに enemyLevelXp 増える（後のステージほど稼げる） */
export function xpForDefeat(reg: Registry, victim: Unit): number {
  const base = reg.enemies.get(victim.defId)?.xpReward ?? 0;
  return base + reg.growth.enemyLevelXp * Math.max(0, victim.level - 1);
}

/**
 * 経験値を渡し、レベルが上がったら能力を上げる。
 * 増えた最大 HP のぶんだけ現在 HP も増やすが、全回復にはしない。
 * 回復を目的にレベルアップを溜める、という戦い方を成立させないため。
 */
export function awardXp(state: BattleState, unit: Unit, amount: number): void {
  if (unit.retired || amount <= 0) return;

  // 倍率を掛けた量の端数は xpCarry に持ち越す（経験値は整数で持つ）。1e-9 は 0.1 + 0.2 のような誤差で 1 つ落とさないため
  const scaled = amount * xpRateOf(state.reg, unit.defId) + unit.xpCarry;
  const gained = Math.floor(scaled + 1e-9);
  unit.xpCarry = Math.max(0, scaled - gained);
  if (gained <= 0) return;

  const before = unit.level;
  const after = applyXp({ level: unit.level, xp: unit.xp }, gained, state.reg.growth);
  unit.level = after.level;
  unit.xp = after.xp;
  if (after.level === before) return;

  const def = state.reg.units.get(unit.defId) ?? state.reg.enemies.get(unit.defId);
  if (!def) return;
  const beforeStats: UnitStats = {
    maxHp: unit.maxHp, power: unit.power, guard: unit.guard, resist: unit.resist, speed: unit.speed,
  };
  const stats = statsForLevel(def, after.level, state.reg.growth.hpScale, unit.statBonus);
  const gainedMaxHp = stats.maxHp - unit.maxHp;
  unit.maxHp = stats.maxHp;
  unit.power = stats.power;
  unit.guard = stats.guard;
  unit.resist = stats.resist;
  unit.speed = stats.speed;
  unit.hp = Math.min(unit.maxHp, unit.hp + Math.max(0, gainedMaxHp));

  state.events.push({
    type: 'levelUp', uid: unit.uid, defId: unit.defId, level: after.level,
    fromLevel: before, before: beforeStats, after: stats,
  });
}

/** 仲間の経験値の倍率（xpRate）。書かない仲間と敵は 1 */
export function xpRateOf(reg: Registry, defId: string): number {
  return reg.units.get(defId)?.xpRate ?? 1;
}

/** 味方にだけ経験値を入れる。敵は育たない */
function awardXpTo(state: BattleState, uid: string, amount: number): void {
  if (amount <= 0) return;
  const unit = state.units.find((u) => u.uid === uid);
  if (!unit || unit.side !== 'player') return;
  awardXp(state, unit, amount);
}

/**
 * その tick のイベントを見て経験値を配る。
 * 命中（当てた側と受けた側）・回復・撃破の3つが入り口で、撃破はとどめ役に全額、
 * ダメージを与えた他の味方に assistRatio ぶんを配る
 */
export function awardXpForEvents(state: BattleState): void {
  const { hitXp, damagedXp, healXp, assistRatio } = state.reg.growth;
  // 走査中に events へ levelUp が積まれるので、先にコピーを取る
  const events = [...state.events];
  for (const ev of events) {
    if (ev.type === 'hit') {
      awardXpTo(state, ev.sourceUid, hitXp);
      // 攻撃を受けた味方にも少し入る（盾役が受けて育つ）。awardXpTo は味方にしか入れない
      awardXpTo(state, ev.targetUid, damagedXp);
    } else if (ev.type === 'heal') {
      awardXpTo(state, ev.sourceUid, healXp);
    } else if (ev.type === 'unitDefeated') {
      const victim = state.units.find((u) => u.uid === ev.uid);
      const reward = victim ? xpForDefeat(state.reg, victim) : (state.reg.enemies.get(ev.defId)?.xpReward ?? 0);
      if (ev.byUid !== null) awardXpTo(state, ev.byUid, reward);
      const assist = Math.floor(reward * assistRatio);
      for (const uid of victim?.damagedBy ?? []) {
        // とどめ役は全額を受け取っているので二重取りさせない
        if (uid === ev.byUid) continue;
        awardXpTo(state, uid, assist);
      }
    }
  }
}
