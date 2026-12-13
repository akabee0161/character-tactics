/** 敵 1 体を通常の攻撃で倒すのに要る回数（ステージの enemyLevel を決める目安。npm run hits） */
import { computeDamage } from './combat';
import type { Unit } from './types';

export function hitsToKill(attacker: Unit, victim: Unit): number {
  const dmg = computeDamage({
    power: attacker.power,
    guard: victim.guard,
    resist: victim.resist,
    ignoresGuard: attacker.ignoresGuard,
    attackKind: attacker.attack,
    bowDamageCap: victim.bowDamageCap,
    bondBonus: 0,
    neraiuchi: false,
    targetFunbaru: false,
  });
  return Math.ceil(victim.hp / dmg);
}
