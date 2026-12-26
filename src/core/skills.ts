import { bondSupporters, BOND_RANGE } from './bonds';
import { nearestWithin } from './combat';
import { MELEE_RANGE } from './constants';
import { throughMist } from './damage';
import { hostilesOf, playerUnits } from './sim';
import { skillParam } from '../engine/registry';
import type { Registry } from '../engine/registry';
import { clampToMap, distance, distanceToSegment, fitInCell, hasClearPath } from './field';
import type { BattleState, Unit, Vec2, Grid } from './types';

/** skills.json に値がなかったときのふぉーるばっく。JSON が正なのでふつうは使われない */
export const FUNBARU_DURATION = 5;
export const OMAJINAI_HEAL = 12;
export const TEATE_HEAL = 3;
export const KAKENUKERU_DAMAGE = 5;
export const HIKITSUKERU_RANGE = 96;
export const HIKITSUKERU_DURATION = 6;
export const HINOAME_RADIUS = 48;
export const HINOAME_DAMAGE = 6;
export const TSUKI_LENGTH = 80;
export const TSUKI_DAMAGE = 7;
export const HAGEMASU_RANGE = 120;
export const HAGEMASU_POWER = 2;
export const HAGEMASU_DURATION = 8;
export const KYUUKOUKA_RADIUS = 32;
export const KYUUKOUKA_DAMAGE = 8;
export const KEKKAI_RANGE = 120;
export const KEKKAI_RESIST = 6;
export const KEKKAI_DURATION = 8;
export const TATAKIWARI_DAMAGE = 14;
export const TATAKIWARI_RANGE = 32;
export const DEFAULT_SKILL_COOLDOWN = 10;

/** 技の見た目を描くための値。効果が書くだけで、計算には使わない */
export type SkillOut = { aim: Vec2 | null; affected: Vec2[] };

export type SkillContext = { state: BattleState; self: Unit; dest?: Vec2; out: SkillOut };

/**
 * 効果の本体。戻り値は「当てた数」。発動できなかった場合だけ null を返す
 * （呼び出し側はそのとき使用回数も消費させない。数そのものは今は読まれない）。
 */
export type SkillEffect = (ctx: SkillContext) => number | null;

/** 必殺技が敵 1 体に当たったときの処理。ダメージ・最後に当てた相手・アシストの記録・hit イベント */
export function skillHit(state: BattleState, self: Unit, enemy: Unit, rawDamage: number, fromPos: Vec2): void {
  const { damage, mist } = throughMist(state, enemy, rawDamage);
  enemy.hp -= damage;
  enemy.lastHitBy = self.uid;
  if (!enemy.damagedBy.includes(self.uid)) enemy.damagedBy.push(self.uid);
  state.events.push({
    type: 'hit', targetUid: enemy.uid, targetPos: { ...enemy.pos }, amount: damage,
    sourceUid: self.uid, sourceDefId: self.defId, attackKind: self.attack, sourcePos: { ...fromPos }, neraiuchi: false, ...mist,
  });
}

/**
 * 技のダメージ・回復量。skills.json の基本量（damage / heal）+ 使ったユニットの攻撃力（魔力）。
 * 基本量は skills.json で hpScale 倍済み。回復（heal）だけは魔力の分にも hpScale を掛け、最大 HP に対する回復の割合を倍率 1 のときに保つ。
 * ダメージ（damage）の攻撃力の分は倍率を掛けない（工程 2 の式のまま）。
 * はげます・村の加算（cheerPower・stagePower）は含めない（カードに出る数と同じにするため）
 */
export function skillAmount(
  reg: Registry, skillId: string, key: 'damage' | 'heal', fallback: number, power: number,
): number {
  return skillParam(reg, skillId, key, fallback) + (key === 'heal' ? Math.round(power * reg.growth.hpScale) : power);
}

/** 使い手が動く必殺技の着地点（届く距離と地形で寄せた後）。動かない技と、降りる場所が無いときは null */
export function skillLanding(reg: Registry, grid: Grid, skillId: string, from: Vec2, dest: Vec2): Vec2 | null {
  if (skillId !== 'kakenukeru' && skillId !== 'kyuukouka') return null;
  const maxCells = skillParam(reg, skillId, 'maxCells', 0);
  const to = maxCells > 0 ? limitReach(from, dest, maxCells * grid.cell) : dest;
  // 駆け抜けるは足元が壁にかからない位置へ寄せる。急降下は飛んで降りるので、マップの内側へ寄せるだけ
  return skillId === 'kakenukeru' ? fitInCell(grid, to) : clampToMap(grid, to);
}

export const SKILL_EFFECTS: Record<string, SkillEffect> = {
  funbaru: ({ state, self }) => {
    self.funbaruUntil = state.time + skillParam(state.reg, 'funbaru', 'duration', FUNBARU_DURATION);
    return 0;
  },

  neraiuchi: ({ self }) => {
    self.neraiuchiArmed = true;
    return 0;
  },

  omajinai: ({ state, self, out }) => {
    const range = skillParam(state.reg, 'omajinai', 'range', BOND_RANGE);
    const heal = skillAmount(state.reg, 'omajinai', 'heal', OMAJINAI_HEAL, self.power);
    const candidates = playerUnits(state).filter((u) => distance(self.pos, u.pos) <= range);
    if (candidates.length === 0) return null;
    let target = candidates[0]!;
    for (const c of candidates) {
      if (c.hp / c.maxHp < target.hp / target.maxHp) target = c;
    }
    const before = target.hp;
    target.hp = Math.min(target.maxHp, target.hp + heal);
    const healed = target.hp - before;
    if (healed > 0) {
      out.affected.push({ ...target.pos });
      state.events.push({
        type: 'heal', targetPos: { ...target.pos }, amount: healed,
        sourceUid: self.uid, sourceDefId: self.defId, sourcePos: { ...self.pos },
      });
    }
    return 0;
  },

  // 範囲内の生きている味方全員（自分を含む）を回復する。HP が減っている者が 1 人もいなければ出さない（使用回数を消費しない）
  teate: ({ state, self, out }) => {
    const range = skillParam(state.reg, 'teate', 'range', BOND_RANGE);
    const heal = skillAmount(state.reg, 'teate', 'heal', TEATE_HEAL, self.power);
    const targets = playerUnits(state).filter((u) => u.hp > 0 && u.hp < u.maxHp && distance(self.pos, u.pos) <= range);
    if (targets.length === 0) return null;
    for (const target of targets) {
      const before = target.hp;
      target.hp = Math.min(target.maxHp, target.hp + heal);
      out.affected.push({ ...target.pos });
      state.events.push({
        type: 'heal', targetPos: { ...target.pos }, amount: target.hp - before,
        sourceUid: self.uid, sourceDefId: self.defId, sourcePos: { ...self.pos },
      });
    }
    return 0;
  },

  kakenukeru: ({ state, self, dest, out }) => {
    if (!dest) return null;
    const to = skillLanding(state.reg, state.grid, 'kakenukeru', self.pos, dest);
    if (!to) return null;
    const from = { ...self.pos };
    // 移動と同じ基準。点をまばらに調べると、点と点のあいだで箱が壁の角をかすめる経路を通してしまう
    if (!hasClearPath(state.grid, from, to)) return null;
    const damage = skillAmount(state.reg, 'kakenukeru', 'damage', KAKENUKERU_DAMAGE, self.power);
    let hits = 0;
    for (const enemy of hostilesOf(state, self)) {
      if (distanceToSegment(enemy.pos, from, to) > MELEE_RANGE) continue;
      skillHit(state, self, enemy, damage, from);
      out.affected.push({ ...enemy.pos });
      hits++;
    }
    out.aim = { ...to };
    self.pos = { ...to };
    self.goalField = null;
    self.goalPos = null;
    self.engagedWith = null;
    return hits;
  },

  hikitsukeru: ({ state, self, out }) => {
    const range = skillParam(state.reg, 'hikitsukeru', 'range', HIKITSUKERU_RANGE);
    self.tauntUntil = state.time + skillParam(state.reg, 'hikitsukeru', 'duration', HIKITSUKERU_DURATION);
    const taunted = hostilesOf(state, self).filter((e) => distance(self.pos, e.pos) <= range);
    for (const e of taunted) out.affected.push({ ...e.pos });
    return taunted.length;
  },

  hinoame: ({ state, self, dest, out }) => {
    if (!dest) return null;
    const radius = skillParam(state.reg, 'hinoame', 'radius', HINOAME_RADIUS);
    const damage = skillAmount(state.reg, 'hinoame', 'damage', HINOAME_DAMAGE, self.power);
    out.aim = { ...dest };
    let hits = 0;
    for (const enemy of hostilesOf(state, self)) {
      if (distance(enemy.pos, dest) > radius) continue;
      skillHit(state, self, enemy, damage, self.pos);
      out.affected.push({ ...enemy.pos });
      hits++;
    }
    return hits;
  },

  tsuki: ({ state, self, out }) => {
    const length = skillParam(state.reg, 'tsuki', 'length', TSUKI_LENGTH);
    const damage = skillAmount(state.reg, 'tsuki', 'damage', TSUKI_DAMAGE, self.power);
    const hostiles = hostilesOf(state, self);
    // 向きは交戦中の相手。いなければ長さの内で最寄りの敵
    const engaged = self.engagedWith === null ? undefined : hostiles.find((e) => e.uid === self.engagedWith);
    const target = engaged ?? nearestWithin(self.pos, hostiles, length);
    if (!target) return null;
    const d = distance(self.pos, target.pos);
    // 重なっていて向きが決まらないときは出さない（0 で割らない）
    if (d === 0) return null;
    const to = {
      x: self.pos.x + ((target.pos.x - self.pos.x) / d) * length,
      y: self.pos.y + ((target.pos.y - self.pos.y) / d) * length,
    };
    out.aim = { ...to };
    let hits = 0;
    for (const enemy of hostiles) {
      if (distanceToSegment(enemy.pos, self.pos, to) > MELEE_RANGE / 2) continue;
      skillHit(state, self, enemy, damage, self.pos);
      out.affected.push({ ...enemy.pos });
      hits++;
    }
    return hits;
  },

  tatakiwari: ({ state, self, out }) => {
    const range = skillParam(state.reg, 'tatakiwari', 'range', TATAKIWARI_RANGE);
    const damage = skillAmount(state.reg, 'tatakiwari', 'damage', TATAKIWARI_DAMAGE, self.power);
    const target = nearestWithin(self.pos, hostilesOf(state, self), range);
    if (!target) return null;
    skillHit(state, self, target, damage, self.pos);
    out.aim = { ...target.pos };
    out.affected.push({ ...target.pos });
    return 1;
  },

  hagemasu: ({ state, self, out }) => {
    const range = skillParam(state.reg, 'hagemasu', 'range', HAGEMASU_RANGE);
    const power = skillParam(state.reg, 'hagemasu', 'power', HAGEMASU_POWER);
    const until = state.time + skillParam(state.reg, 'hagemasu', 'duration', HAGEMASU_DURATION);
    const allies = playerUnits(state).filter((u) => u.hp > 0 && distance(self.pos, u.pos) <= range);
    for (const a of allies) {
      a.cheerUntil = until;
      a.cheerPower = power;
      out.affected.push({ ...a.pos });
    }
    return allies.length;
  },

  kyuukouka: ({ state, self, dest, out }) => {
    if (!dest) return null;
    const radius = skillParam(state.reg, 'kyuukouka', 'radius', KYUUKOUKA_RADIUS);
    const damage = skillAmount(state.reg, 'kyuukouka', 'damage', KYUUKOUKA_DAMAGE, self.power);
    // 飛んで降りるので、壁の向こうでも行ける
    const to = skillLanding(state.reg, state.grid, 'kyuukouka', self.pos, dest);
    if (!to) return null;
    const from = { ...self.pos };
    let hits = 0;
    for (const enemy of hostilesOf(state, self)) {
      if (distance(enemy.pos, to) > radius) continue;
      skillHit(state, self, enemy, damage, from);
      out.affected.push({ ...enemy.pos });
      hits++;
    }
    out.aim = { ...to };
    self.pos = to;
    self.goalField = null;
    self.goalPos = null;
    self.engagedWith = null;
    return hits;
  },

  kekkai: ({ state, self, out }) => {
    const range = skillParam(state.reg, 'kekkai', 'range', KEKKAI_RANGE);
    const resist = skillParam(state.reg, 'kekkai', 'resist', KEKKAI_RESIST);
    const until = state.time + skillParam(state.reg, 'kekkai', 'duration', KEKKAI_DURATION);
    const allies = playerUnits(state).filter((u) => u.hp > 0 && distance(self.pos, u.pos) <= range);
    for (const a of allies) {
      a.wardUntil = until;
      a.wardResist = resist;
      out.affected.push({ ...a.pos });
    }
    return allies.length;
  },
};

export const SKILL_EFFECT_IDS: readonly string[] = Object.keys(SKILL_EFFECTS);

export function canUseSkill(state: BattleState, uid: string): boolean {
  if (state.phase !== 'battle') return false;
  const unit = state.units.find((u) => u.uid === uid && u.side === 'player');
  if (!unit) return false;
  return !unit.retired && state.time >= unit.skillCooldownUntil;
}

export function useSkill(state: BattleState, uid: string, dest?: Vec2): boolean {
  if (!canUseSkill(state, uid)) return false;
  const self = state.units.find((u) => u.uid === uid)!;
  const effect = SKILL_EFFECTS[self.skillId ?? ''];
  if (!effect) return false;

  const fromPos = { ...self.pos };
  const out: SkillOut = { aim: null, affected: [] };
  if (effect({ state, self, dest, out }) === null) return false;

  const cooldown = skillParam(state.reg, self.skillId!, 'cooldown', DEFAULT_SKILL_COOLDOWN);
  self.skillCooldownUntil = state.time + cooldown;
  state.events.push({
    type: 'skill', uid: self.uid, defId: self.defId, skillId: self.skillId!,
    fromPos, toPos: { ...self.pos }, aim: out.aim, affected: out.affected,
  });
  return true;
}

/** from から dest へ向かう点を、from から max より遠くならないよう、向きを保って止める */
export function limitReach(from: Vec2, dest: Vec2, max: number): Vec2 {
  const d = distance(from, dest);
  if (d <= max) return dest;
  const k = max / d;
  return { x: from.x + (dest.x - from.x) * k, y: from.y + (dest.y - from.y) * k };
}
