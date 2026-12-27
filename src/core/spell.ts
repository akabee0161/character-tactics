import { applyDamage, mistRate } from './damage';
import { distance } from './field';
import type { SpellDef } from '../engine/schema/units';
import type { BattleState, HitSource, PendingSpell, Unit, Vec2 } from './types';

/** 予告の丸の中か（縁を含む） */
export function inSpell(spell: Pick<PendingSpell, 'pos' | 'radius'>, pos: Vec2): boolean {
  return distance(spell.pos, pos) <= spell.radius;
}

/**
 * 狙う場所。生きている仲間の位置のうち、丸に一番多くの仲間が入る所。
 * 人数が同じなら、使い手に近い方。生きている仲間がいなければ null
 */
export function pickSpellPos(players: readonly Unit[], casterPos: Vec2, radius: number): Vec2 | null {
  const living = players.filter((u) => !u.retired && u.hp > 0);
  let best: { pos: Vec2; count: number; dist: number } | null = null;
  for (const c of living) {
    const count = living.filter((u) => inSpell({ pos: c.pos, radius }, u.pos)).length;
    const dist = distance(casterPos, c.pos);
    if (best === null || count > best.count || (count === best.count && dist < best.dist)) {
      best = { pos: c.pos, count, dist };
    }
  }
  return best === null ? null : { ...best.pos };
}

/** 霧の守りが残ったまま MIST_RAGE_FROM 秒を過ぎると、MIST_RAGE_STEP 秒ごとに大魔法の広さと威力が 1 倍ぶん増す */
export const MIST_RAGE_FROM = 120;
export const MIST_RAGE_STEP = 40;

/**
 * 大魔法の広さと威力の倍率。霧の守りがあると倒せず、戦闘を途中でやめる操作も無いので、
 * 耐え続けて終わらない戦いにならないよう、時間で強くして決着させる。守りが無ければいつも 1
 */
export function mistRage(state: BattleState, caster: Unit): number {
  return mistRate(state, caster) === 1 ? 1 : 1 + Math.max(0, state.time - MIST_RAGE_FROM) / MIST_RAGE_STEP;
}

/** 大魔法を持つ、生きている敵のうち先に並んだ 1 体 */
function findCaster(state: BattleState): { unit: Unit; spell: SpellDef } | null {
  for (const unit of state.units) {
    if (unit.side !== 'enemy' || unit.retired || unit.hp <= 0) continue;
    const spell = state.reg.enemies.get(unit.defId)?.spell;
    if (spell) return { unit, spell };
  }
  return null;
}

/** 丸の中の生きている仲間へダメージを与える。防御は applyDamage が見る（魔法防御・結界・踏ん張る） */
function land(state: BattleState, spell: PendingSpell, caster: Unit): void {
  const source: HitSource = {
    uid: caster.uid, defId: caster.defId, attack: 'magic', pos: { ...spell.pos },
    neraiuchi: false, power: spell.power, bondBonus: 0, ignoresGuard: false,
  };
  for (const u of state.units) {
    if (u.side === 'player' && !u.retired && u.hp > 0 && inSpell(spell, u.pos)) applyDamage(state, source, u);
  }
  state.events.push({ type: 'spellLanded', pos: { ...spell.pos }, radius: spell.radius });
}

/** 大魔法を 1 tick 進める。丸は同時に 1 つだけ。使い手が倒れた予告は、落ちずに消える */
export function updateSpell(state: BattleState): void {
  const pending = state.spell;
  if (pending !== null) {
    const caster = state.units.find((u) => u.uid === pending.casterUid);
    if (!caster || caster.retired || caster.hp <= 0) {
      state.spell = null;
    } else if (state.time >= pending.landsAt) {
      land(state, pending, caster);
      state.spell = null;
    }
    return;
  }

  const caster = findCaster(state);
  if (caster === null) {
    // 次に現れる使い手は、現れてから数え直す（古い時刻を残すと、予告が続けて出る）
    state.nextSpellAt = null;
    return;
  }
  const { unit, spell } = caster;
  state.nextSpellAt ??= state.time + spell.interval;
  if (state.time < state.nextSpellAt) return;
  const rage = mistRage(state, unit);
  const radius = spell.radius * rage;
  const pos = pickSpellPos(state.units.filter((u) => u.side === 'player'), unit.pos, radius);
  if (pos === null) return;
  state.spell = {
    casterUid: unit.uid, pos, radius, power: Math.round(spell.power * rage),
    startedAt: state.time, landsAt: state.time + spell.warn,
  };
  state.nextSpellAt += spell.interval;
  // 使い手の攻撃の動きを再生させる
  state.events.push({ type: 'attack', uid: unit.uid, defId: unit.defId, pos: { ...unit.pos }, targetPos: { ...pos } });
}
