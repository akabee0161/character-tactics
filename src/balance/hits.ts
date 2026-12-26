/** 敵 1 体を通常の攻撃で倒すのに要る回数（ステージの enemyLevel を決める目安。npm run hits） */
import { computeDamage } from '../core/combat';
import type { StageDef } from '../engine/schema/stage';
import type { Unit } from '../core/types';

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

/** レベルの引数。1 以上の安全な整数だけ数にし、それ以外（0・小数・文字・桁が多すぎて Infinity や丸めが出る数）は NaN */
export function parseLevelArg(text: string): number {
  if (!/^[1-9][0-9]*$/.test(text)) return NaN;
  const n = Number(text);
  return Number.isSafeInteger(n) ? n : NaN;
}

/** そのステージに出る敵の defId（最初の敵・波の敵・説得の相手。重ねない） */
export function stageEnemyDefIds(stage: StageDef): string[] {
  return [...new Set([
    ...stage.enemies.map((e) => e.defId),
    ...stage.waves.flatMap((w) => w.enemies.map((e) => e.defId)),
    ...stage.persuasions.map((p) => p.foeId),
  ])];
}
