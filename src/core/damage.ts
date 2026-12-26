import { computeDamage, isFunbaruActive } from './combat';
import { PINCH_RATIO } from './constants';
import { zarubaItemCount } from './story';
import type { BattleState, HitSource, Unit } from './types';

/** 結界の分を足した、いまの魔法防御 */
export function effectiveResist(u: Unit, time: number): number {
  return u.resist + (time < u.wardUntil ? u.wardResist : 0);
}

/** 黒い霧の守りで、この相手へのダメージに掛かる倍率。守りが無い・破るアイテムがそろっているなら 1 */
export function mistRate(state: BattleState, target: Unit): number {
  return state.reg.enemies.get(target.defId)?.mistGuard?.[zarubaItemCount(state.itemsBefore)] ?? 1;
}

/** 霧の守りを通した後のダメージ（最低 1）。はじかれたら、戦いごとに 1 回だけ mistBlocked を出す */
export function throughMist(state: BattleState, target: Unit, damage: number): { damage: number; mist: { mist?: true } } {
  const rate = mistRate(state, target);
  if (rate === 1) return { damage, mist: {} };
  if (!state.mistTold) {
    state.mistTold = true;
    // 倒れると負けになるので必ず戦場にいる、先頭の仲間に言わせる
    const teller = state.units.find((u) => u.side === 'player' && u.defId === state.stage.roster[0]);
    if (teller) state.events.push({ type: 'mistBlocked', uid: teller.uid, defId: teller.defId });
  }
  return { damage: Math.max(1, Math.round(damage * rate)), mist: { mist: true } };
}

/**
 * 命中1回ぶんを解決する。近接の攻撃も飛翔体の着弾も必ずここを通す。
 * 2箇所に分けて書くと、ピンチの判定などがすぐに食い違う
 */
export function applyDamage(state: BattleState, source: HitSource, target: Unit): number {
  const before = target.hp;
  const { damage: dmg, mist } = throughMist(state, target, computeDamage({
    power: source.power,
    guard: target.guard,
    resist: effectiveResist(target, state.time),
    ignoresGuard: source.ignoresGuard,
    attackKind: source.attack,
    bowDamageCap: target.bowDamageCap,
    bondBonus: source.bondBonus,
    neraiuchi: source.neraiuchi,
    targetFunbaru: isFunbaruActive(target, state.time),
  }));

  target.hp -= dmg;
  target.lastHitBy = source.uid;
  if (!target.damagedBy.includes(source.uid)) target.damagedBy.push(source.uid);

  state.events.push({
    type: 'hit', targetUid: target.uid, targetPos: { ...target.pos }, amount: dmg,
    sourceUid: source.uid, sourceDefId: source.defId, attackKind: source.attack,
    sourcePos: { ...source.pos }, neraiuchi: source.neraiuchi, ...mist,
  });

  // ピンチのセリフは操作できる味方にだけ出す
  if (target.side === 'player' && target.hp > 0 && !target.pinchShown) {
    const ratio = target.hp / target.maxHp;
    if (ratio < PINCH_RATIO && before / target.maxHp >= PINCH_RATIO) {
      target.pinchShown = true;
      state.events.push({ type: 'pinch', uid: target.uid, defId: target.defId });
    }
  }

  return dmg;
}
